// Name tables shared by the tokenizer, parser, LaTeX writer and compiler.
// Every name is stored in its canonical ASCII spelling ("theta", "asin", "pi").

/** Marks a function that takes one or more arguments (min, max, hypot). */
export const ANY_ARITY = -1

/**
 * Pure function. LaTeX for a function name KaTeX does not know.
 *
 * @param {string} name
 * @returns {string}
 * @example operatorName('sech') // '\\operatorname{sech}'
 */
export function operatorName(name) {
  return `\\operatorname{${name}}`
}

const math1 = (latex, method) => ({ arity: 1, latex, js: ([a]) => `Math.${method}(${a})` })
const reciprocal = (latex, method) => ({ arity: 1, latex, js: ([a]) => `(1/Math.${method}(${a}))` })
const ofReciprocal = (latex, method) => ({ arity: 1, latex, js: ([a]) => `Math.${method}(1/${a})` })
const variadic = method => ({ arity: ANY_ARITY, latex: `\\${method}`, js: args => `Math.${method}(${args.join(',')})` })

/**
 * Built-in functions: canonical name -> {arity, latex, js}.
 * `latex` is the operator prefix (null when latex.js draws the function itself, like sqrt or abs).
 * `js(args, need)` gets argument code strings (each already safe to embed) and `need(helperName)` for HELPERS.
 */
export const FUNCTIONS = {
  sin: math1('\\sin', 'sin'), cos: math1('\\cos', 'cos'), tan: math1('\\tan', 'tan'),
  sec: reciprocal('\\sec', 'cos'), csc: reciprocal('\\csc', 'sin'), cot: reciprocal('\\cot', 'tan'),
  asin: math1('\\arcsin', 'asin'), acos: math1('\\arccos', 'acos'), atan: math1('\\arctan', 'atan'),
  asec: ofReciprocal(operatorName('arcsec'), 'acos'), acsc: ofReciprocal(operatorName('arccsc'), 'asin'),
  acot: ofReciprocal(operatorName('arccot'), 'atan'),
  sinh: math1('\\sinh', 'sinh'), cosh: math1('\\cosh', 'cosh'), tanh: math1('\\tanh', 'tanh'),
  sech: reciprocal(operatorName('sech'), 'cosh'), csch: reciprocal(operatorName('csch'), 'sinh'),
  coth: reciprocal('\\coth', 'tanh'),
  asinh: math1(operatorName('arcsinh'), 'asinh'), acosh: math1(operatorName('arccosh'), 'acosh'),
  atanh: math1(operatorName('arctanh'), 'atanh'),
  exp: math1('\\exp', 'exp'), ln: math1('\\ln', 'log'), log: math1('\\log', 'log10'), log2: math1('\\log_{2}', 'log2'),
  sqrt: math1(null, 'sqrt'), cbrt: math1(null, 'cbrt'),
  nthroot: { arity: 2, latex: null, js: ([x, n]) => `Math.pow(${x},1/${n})` },
  abs: math1(null, 'abs'), floor: math1(null, 'floor'), ceil: math1(null, 'ceil'),
  round: math1(operatorName('round'), 'round'), sign: math1(operatorName('sign'), 'sign'),
  min: variadic('min'), max: variadic('max'),
  hypot: { ...variadic('hypot'), latex: operatorName('hypot') },
  mod: { arity: 2, latex: operatorName('mod'), js: ([a, b], need) => (need('mod'), `_mod(${a},${b})`) },
  atan2: { arity: 2, latex: operatorName('atan2'), js: ([y, x]) => `Math.atan2(${y},${x})` },
}

/** Helper definitions emitted at the top of a compiled body when a function needs them. */
export const HELPERS = {
  mod: 'const _mod=(a,b)=>((a%b)+b)%b;', // Desmos mod: result has the sign of b
}

/** Other spellings people type -> canonical function name. */
export const ALIASES = {
  arcsin: 'asin', arccos: 'acos', arctan: 'atan', arcsec: 'asec', arccsc: 'acsc', arccot: 'acot',
  arcsinh: 'asinh', arccosh: 'acosh', arctanh: 'atanh', arsinh: 'asinh', arcosh: 'acosh', artanh: 'atanh',
  sgn: 'sign',
}

/** `sin^{-1}` means asin, as in Desmos. */
export const INVERSES = {
  sin: 'asin', cos: 'acos', tan: 'atan', sec: 'asec', csc: 'acsc', cot: 'acot',
  sinh: 'asinh', cosh: 'acosh', tanh: 'atanh',
}

/** Greek letter names that stay whole and render as `\name`. */
export const GREEK = ['theta', 'phi', 'rho', 'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'kappa', 'lambda', 'mu',
  'sigma', 'omega', 'psi', 'zeta']

/** Single Unicode characters -> canonical name. */
export const UNICODE_NAMES = {
  'θ': 'theta', 'ϑ': 'theta', 'φ': 'phi', 'ϕ': 'phi', 'ρ': 'rho', 'α': 'alpha', 'β': 'beta', 'γ': 'gamma',
  'δ': 'delta', 'ε': 'epsilon', 'ϵ': 'epsilon', 'κ': 'kappa', 'λ': 'lambda', 'μ': 'mu', 'σ': 'sigma',
  'ω': 'omega', 'ψ': 'psi', 'ζ': 'zeta', 'π': 'pi', 'τ': 'tau',
}

/** LaTeX-only spellings -> canonical name. */
export const LATEX_NAMES = { vartheta: 'theta', varphi: 'phi', varepsilon: 'epsilon', varrho: 'rho' }

/** Built-in constants. */
export const CONSTANTS = {
  pi: { js: 'Math.PI', latex: '\\pi', value: Math.PI },
  tau: { js: '(2*Math.PI)', latex: '\\tau', value: 2 * Math.PI },
  e: { js: 'Math.E', latex: 'e', value: Math.E },
}

/** View-bound names; the app puts their values into P. */
export const BOUNDS = ['xmin', 'xmax', 'ymin', 'ymax', 'zmin', 'zmax', 'rmax']

/** Cartesian coordinates. */
export const COORDS = ['x', 'y', 'z']

/** Coordinates derived from x, y, z: r = √(x²+y²), θ = atan2(y, x), ρ = √(x²+y²+z²), φ = atan2(r, z). */
export const DERIVED = ['r', 'theta', 'rho', 'phi']

/** Names that are coordinates or tuple parameters, never sliders. */
export const RESERVED = new Set([...COORDS, ...DERIVED, 'u', 'v', 't'])

/**
 * Pure function. Canonical spelling of a typed or Unicode name.
 *
 * @param {string} name
 * @returns {string}
 * @example canonicalName('arcsin') // 'asin'
 * @example canonicalName('θ')      // 'theta'
 * @example canonicalName('k')      // 'k'
 */
export function canonicalName(name) {
  return ALIASES[name] ?? UNICODE_NAMES[name] ?? LATEX_NAMES[name] ?? name
}

/**
 * Pure function. True for names the language defines (functions, constants, Greek, view bounds).
 *
 * @param {string} name canonical name
 * @returns {boolean}
 * @example isBuiltinName('sin')   // true
 * @example isBuiltinName('alpha') // true
 * @example isBuiltinName('k')     // false
 */
export function isBuiltinName(name) {
  return name in FUNCTIONS || name in CONSTANTS || GREEK.includes(name) || BOUNDS.includes(name)
}

/** Multi-letter built-in names, used to split letter runs like "sinx" into sin x. */
export const BUILTIN_WORDS = [...Object.keys(FUNCTIONS), ...Object.keys(ALIASES), ...GREEK, 'pi', 'tau', ...BOUNDS]

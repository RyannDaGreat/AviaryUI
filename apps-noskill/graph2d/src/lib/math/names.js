// Shared name tables for the parser, pretty printer and evaluator.

export const GREEK = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
  iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', rho: 'ρ', sigma: 'σ', tau: 'τ',
  upsilon: 'υ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', pi: 'π', Delta: 'Δ', Omega: 'Ω', Sigma: 'Σ',
  Phi: 'Φ', Psi: 'Ψ', Gamma: 'Γ', Lambda: 'Λ',
};

export const GREEK_CHARS = {};
for (const [k, v] of Object.entries(GREEK)) GREEK_CHARS[v] = k;

export const CONSTS = { pi: Math.PI, tau: Math.PI * 2, e: Math.E, inf: Infinity };

export const ALIASES = {
  arcsin: 'asin', arccos: 'acos', arctan: 'atan', arcsinh: 'asinh', arccosh: 'acosh', arctanh: 'atanh',
  ln: 'ln', sum: 'sum', total: 'sum', mean: 'mean', avg: 'mean', len: 'length', count: 'length',
  fact: 'factorial', factorial: 'factorial', sgn: 'sign', ceiling: 'ceil', reverse: 'rev',
  nroot: 'nthroot', stddev: 'stdev', stdev: 'stdev', integral: 'int', diff: 'deriv',
};

export const FUNC_NAMES = new Set([
  'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'asin', 'acos', 'atan', 'arcsin', 'arccos', 'arctan',
  'sinh', 'cosh', 'tanh', 'sech', 'csch', 'coth', 'asec', 'acsc', 'acot', 'asech', 'asinh', 'acosh', 'atanh', 'arcsinh', 'arccosh', 'arctanh',
  'sqrt', 'cbrt', 'nthroot', 'nroot', 'abs', 'exp', 'ln', 'log', 'floor', 'ceil', 'ceiling', 'round', 'sign', 'sgn',
  'factorial', 'fact', 'gamma', 'atan2', 'mod', 'nCr', 'nPr', 'gcd', 'lcm', 'min', 'max',
  'sum', 'total', 'prod', 'int', 'integral', 'deriv', 'mean', 'avg', 'median', 'stdev', 'stddev', 'stdevp', 'var', 'varp',
  'length', 'len', 'count', 'sort', 'rev', 'reverse', 'unique', 'join', 'shuffle', 'random', 'quartile',
  'corr', 'cov', 'distance', 'midpoint', 'polygon', 'lerp', 'clamp', 'cumsum', 'diffs', 'hypot', 'trunc', 'frac',
]);

// Functions that take their first argument as a bound variable name.
export const BINDERS = new Set(['sum', 'prod', 'int']);

export const REL_OPS = new Set(['=', '<', '>', '<=', '>=']);

export function canonicalFunc(name) {
  return ALIASES[name] || name;
}

/**
 * AST (ast.js) -> clean LaTeX in the style MathLive produces, and Desmos-like number display.
 *
 * Parentheses are minimal (precedence-aware), division is \frac, juxtaposition is used for products and \cdot only
 * where juxtaposition would read differently (2\cdot3, a\cdot\left(x+1\right) which would otherwise be a call).
 * parseLatex(toLatex(node)) gives back an equivalent tree (equal up to associativity of + and *, and where a minus sign
 * sits inside a product).
 */
import {BUILTIN_NAMES} from './ast.js';
import {GREEK_NAMES, splitLetterRun} from './parse.js';

const PREC = {regress: 0, cmp: 1, add: 2, mul: 3, neg: 4, pow: 5, postfix: 6, atom: 7};

/** Built-in functions MathLive has a backslash command for; the rest print as \operatorname{name}. */
const LATEX_FUNCTIONS = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'sinh',
  'cosh', 'tanh', 'coth', 'ln', 'log', 'exp', 'min', 'max', 'gcd']);
const BUILTINS = new Set(BUILTIN_NAMES);
const CMP_LATEX = {'<': '<', '>': '>', '<=': '\\le', '>=': '\\ge', '=': '='};
/** Nodes that swallow the multiplicative term to their right (\sum_{n=1}^{3} n x sums n x). */
const GREEDY = new Set(['sum', 'prod', 'deriv']);

/** Default significant digits shown by formatNumber (Desmos shows about ten). */
const DEFAULT_DIGITS = 10;
/** formatNumber switches to a\times10^{b} at or above 10^12 and below 10^-6, like the Desmos display. */
const SCI_MAX_EXPONENT = 12;
const SCI_MIN_EXPONENT = -6;

/**
 * Pure function. Precedence level of a node as printed (higher binds tighter).
 *
 * @param {object} node
 * @returns {number}
 * @example precOf({type: 'bin', op: '+'}) // 2
 */
function precOf(node) {
  switch (node.type) {
    case 'regress': return PREC.regress;
    case 'cmp': case 'and': return PREC.cmp;
    case 'bin': return {'+': PREC.add, '-': PREC.add, '*': PREC.mul, '/': PREC.atom, '^': PREC.pow}[node.op];
    case 'neg': return PREC.neg;
    case 'num': return node.value < 0 ? PREC.neg : PREC.atom;
    case 'sum': case 'prod': case 'deriv': case 'integral': return PREC.mul;
    case 'factorial': case 'index': case 'member': return PREC.postfix;
    default: return PREC.atom;
  }
}

/**
 * Pure function. Wraps LaTeX in \left( \right).
 *
 * @param {string} s
 * @returns {string}
 * @example paren('x+1') // '\\left(x+1\\right)'
 */
const paren = s => `\\left(${s}\\right)`;

/**
 * Pure function. Prints a node, in parentheses when it binds looser than `minPrec`.
 *
 * @param {object} node
 * @param {number} minPrec
 * @returns {string}
 * @example wrap({type: 'bin', op: '+', left: {type: 'sym', name: 'a'}, right: {type: 'num', value: 1}}, 3) // '\\left(a+1\\right)'
 */
const wrap = (node, minPrec) => precOf(node) >= minPrec ? toLatex(node) : paren(toLatex(node));

/**
 * Pure function. Concatenates LaTeX, adding a space when a command name would run into a letter (\pi r, \le x).
 *
 * @param {string} a
 * @param {string} b
 * @returns {string}
 * @example join('2\\pi', 'r') // '2\\pi r'
 * @example join('2', 'x') // '2x'
 */
const join = (a, b) => /\\[a-zA-Z]+$/.test(a) && /^[a-zA-Z]/.test(b) ? `${a} ${b}` : a + b;

/**
 * Pure function. A sub- or superscript body: one digit or letter bare (x^2), anything longer in braces (x^{10}).
 *
 * @param {string} s
 * @returns {string}
 * @example script('2') // '2'
 * @example script('-1') // '{-1}'
 */
const script = s => /^[a-zA-Z0-9]$/.test(s) ? s : `{${s}}`;

/**
 * Pure function. Prints a finite non-negative number as plain decimal digits (no exponent), exactly.
 *
 * @param {number} value
 * @returns {string}
 * @example plainDecimal(1e-7) // '0.0000001'
 * @example plainDecimal(1.5e21) // '1500000000000000000000'
 */
function plainDecimal(value) {
  const s = String(value);
  if (!s.includes('e')) return s;
  const [mantissa, exponent] = s.split('e');
  const digits = mantissa.replace('.', '');
  const point = (mantissa.includes('.') ? mantissa.indexOf('.') : mantissa.length) + Number(exponent);
  if (point <= 0) return '0.' + '0'.repeat(-point) + digits;
  if (point >= digits.length) return digits + '0'.repeat(point - digits.length);
  return digits.slice(0, point) + '.' + digits.slice(point);
}

/**
 * Pure function. LaTeX for a number literal, exact (so it parses back to the same value).
 *
 * @param {number} value
 * @returns {string}
 * @example numberLatex(2.5) // '2.5'
 * @example numberLatex(-Infinity) // '-\\infty'
 */
function numberLatex(value) {
  if (Number.isNaN(value)) return '\\mathrm{undefined}';
  if (value < 0) return '-' + numberLatex(-value);
  return value === Infinity ? '\\infty' : plainDecimal(value);
}

/**
 * Pure function. LaTeX for a symbol name: Greek as commands, subscripts after an underscore.
 *
 * @param {string} name
 * @returns {string}
 * @example symbolLatex('theta') // '\\theta'
 * @example symbolLatex('x_12') // 'x_{12}'
 * @example symbolLatex('a_1') // 'a_1'
 */
export function symbolLatex(name) {
  const cut = name.indexOf('_');
  const base = cut < 0 ? name : name.slice(0, cut), sub = cut < 0 ? '' : name.slice(cut + 1);
  const head = GREEK_NAMES.has(base) ? '\\' + base : base.length === 1 ? base : `\\operatorname{${base}}`;
  if (!sub) return head;
  return head + '_' + (GREEK_NAMES.has(sub) ? `{\\${sub}}` : script(sub));
}

/**
 * Pure function. LaTeX for a function name: \sin, \operatorname{mean}, or a user name f, f_1, \alpha.
 *
 * @param {string} name
 * @returns {string}
 * @example functionNameLatex('sin') // '\\sin'
 * @example functionNameLatex('mean') // '\\operatorname{mean}'
 * @example functionNameLatex('f') // 'f'
 */
function functionNameLatex(name) {
  if (LATEX_FUNCTIONS.has(name)) return '\\' + name;
  const base = name.split('_')[0];
  if (!BUILTINS.has(name) && (base.length === 1 || GREEK_NAMES.has(base))) return symbolLatex(name);
  return `\\operatorname{${name}}`;
}

/**
 * Pure function. True when a printed operand ends with a name that a following "(" would turn into a call.
 *
 * @param {string} s
 * @returns {boolean}
 * @example endsWithCallableName('2a_1') // true
 * @example endsWithCallableName('\\pi') // false
 */
function endsWithCallableName(s) {
  const bare = s.replace(/_(\{[^{}]*\}|[a-zA-Z0-9])$/, '');
  const m = /(\\?)([a-zA-Z]+)$/.exec(bare);
  if (!m) return false;
  return m[1] ? GREEK_NAMES.has(m[2]) && m[2] !== 'pi' && m[2] !== 'tau' : true;
}

/**
 * Pure function. True when juxtaposing two printed factors would read differently, so they need \cdot: two numbers
 * (2\cdot3), a name before a bracket (a\cdot\left(x\right) is not a call), or letters that would merge into a built-in
 * name (s\cdot in).
 *
 * @param {string} left
 * @param {string} right
 * @returns {boolean}
 * @example needsCdot('2', '3') // true
 * @example needsCdot('2', 'x') // false
 */
function needsCdot(left, right) {
  if (/[\d.]$/.test(left) && /^[\d.]/.test(right)) return true;
  if (right.startsWith('\\left[')) return true;
  if (right.startsWith('\\left(') && endsWithCallableName(left)) return true;
  const tail = /(^|[^\\a-zA-Z^_])([a-zA-Z]+)$/.exec(left)?.[2], head = /^[a-zA-Z]+/.exec(right)?.[0];
  if (!tail || !head) return false;
  return splitLetterRun(tail + head).join(' ') !== [...splitLetterRun(tail), ...splitLetterRun(head)].join(' ');
}

/**
 * Pure function. True when a node, printed as the left factor of a product, would swallow the right factor
 * (\sum, \prod, \frac{d}{dx} at its right end).
 *
 * @param {object} node
 * @returns {boolean}
 * @example endsGreedy({type: 'sum'}) // true
 */
function endsGreedy(node) {
  if (GREEDY.has(node.type)) return true;
  if (node.type === 'neg') return endsGreedy(node.arg);
  return node.type === 'bin' && node.op === '*' && endsGreedy(node.right);
}

/**
 * Pure function. LaTeX for a product, juxtaposed where unambiguous.
 *
 * @param {object} left
 * @param {object} right
 * @returns {string}
 * @example productLatex({type: 'num', value: 2}, {type: 'sym', name: 'x'}) // '2x'
 */
function productLatex(left, right) {
  const l = endsGreedy(left) ? paren(toLatex(left)) : wrap(left, PREC.mul);
  const r = precOf(right) === PREC.neg || precOf(right) < PREC.mul ? paren(toLatex(right)) : toLatex(right);
  return needsCdot(l, r) ? join(l + '\\cdot', r) : join(l, r);
}

/**
 * Pure function. LaTeX for the operand of a unary minus.
 *
 * @param {object} arg
 * @returns {string}
 * @example negOperand({type: 'sym', name: 'x'}) // 'x'
 */
function negOperand(arg) {
  const bare = precOf(arg) >= PREC.neg || (arg.type === 'bin' && arg.op === '*') || precOf(arg) === PREC.mul;
  return bare ? toLatex(arg) : paren(toLatex(arg));
}

/**
 * Pure function. LaTeX for the body of a sum, product or derivative (a multiplicative term).
 *
 * @param {object} body
 * @returns {string}
 * @example bodyLatex({type: 'sym', name: 'n'}) // 'n'
 */
const bodyLatex = body => precOf(body) >= PREC.mul ? toLatex(body) : paren(toLatex(body));

/**
 * Pure function. LaTeX for a binary operation.
 *
 * @param {object} node - a bin node
 * @returns {string}
 * @example binLatex({type: 'bin', op: '/', left: {type: 'num', value: 1}, right: {type: 'num', value: 2}}) // '\\frac{1}{2}'
 */
function binLatex({op, left, right}) {
  if (op === '/') return `\\frac{${toLatex(left)}}{${toLatex(right)}}`;
  if (op === '^') {
    const base = precOf(left) < PREC.postfix || (left.type === 'bin' && left.op === '/') ? paren(toLatex(left)) : toLatex(left);
    return base + '^' + script(toLatex(right));
  }
  if (op === '*') return productLatex(left, right);
  const r = op === '+' && right.type === 'bin' && right.op === '+' ? toLatex(right) : wrap(right, PREC.mul);
  return wrap(left, PREC.add) + op + r;
}

/**
 * Pure function. LaTeX for a function call: \sin\left(x\right), \sqrt{x}, \left|x\right|, \log_2\left(8\right).
 *
 * @param {object} node - a call node
 * @returns {string}
 * @example callLatex({type: 'call', name: 'sqrt', args: [{type: 'sym', name: 'x'}]}) // '\\sqrt{x}'
 */
function callLatex({name, args, base, power, prime}) {
  const arg = k => toLatex(args[k]);
  if (!base && !power && !prime) {
    if (name === 'sqrt' && args.length === 1) return `\\sqrt{${arg(0)}}`;
    if (name === 'nthroot' && args.length === 2) return `\\sqrt[${arg(1)}]{${arg(0)}}`;
    if (name === 'abs' && args.length === 1) return `\\left|${arg(0)}\\right|`;
    if (name === 'floor' && args.length === 1) return `\\left\\lfloor ${arg(0)}\\right\\rfloor`;
    if (name === 'ceil' && args.length === 1) return `\\left\\lceil ${arg(0)}\\right\\rceil`;
    if (name === 'nCr' && args.length === 2) return `\\binom{${arg(0)}}{${arg(1)}}`;
  }
  const head = functionNameLatex(name) + "'".repeat(prime ?? 0) + (base ? '_' + script(toLatex(base)) : '') +
    (power ? '^' + script(toLatex(power)) : '');
  return head + paren(args.map(toLatex).join(','));
}

/**
 * Pure function. LaTeX for a piecewise condition; `and` prints as commas.
 *
 * @param {object} cond
 * @returns {string}
 * @example conditionLatex({type: 'and', args: [{type: 'sym', name: 'a'}, {type: 'sym', name: 'b'}]}) // 'a,b'
 */
const conditionLatex = cond => cond.type === 'and' ? cond.args.map(toLatex).join(',') : toLatex(cond);

/**
 * Pure function. The inside of a range: 1...10 or 1,3,...,11.
 *
 * @param {object} node - a range node
 * @returns {string}
 * @example rangeInner({type: 'range', start: {type: 'num', value: 1}, step: null, end: {type: 'num', value: 9}}) // '1...9'
 */
function rangeInner({start, step, end}) {
  if (!step) return `${toLatex(start)}...${toLatex(end)}`;
  const second = step.type === 'bin' && step.op === '-' && JSON.stringify(step.right) === JSON.stringify(start)
    ? step.left : {type: 'bin', op: '+', left: start, right: step};
  return `${toLatex(start)},${toLatex(second)},...,${toLatex(end)}`;
}

/**
 * Pure function. AST node -> LaTeX in MathLive's style.
 *
 * @param {object} node
 * @returns {string}
 * @example toLatex({type: 'bin', op: '*', left: {type: 'num', value: 2}, right: {type: 'sym', name: 'x'}}) // '2x'
 * @example toLatex(parseLatex('y=\\frac{\\sin x}{x}')) // 'y=\\frac{\\sin\\left(x\\right)}{x}'
 */
export function toLatex(node) {
  switch (node.type) {
    case 'num': return numberLatex(node.value);
    case 'sym': return symbolLatex(node.name);
    case 'neg': return '-' + negOperand(node.arg);
    case 'bin': return binLatex(node);
    case 'call': return callLatex(node);
    case 'factorial': return wrap(node.arg, PREC.postfix) + '!';
    case 'deriv': {
      const order = node.order === 1 ? '' : '^' + script(String(node.order));
      return join(`\\frac{d${order}}{${join('d', symbolLatex(node.var))}${order}}`, bodyLatex(node.body));
    }
    case 'integral': return join(`\\int_{${toLatex(node.lower)}}^{${toLatex(node.upper)}}`, wrap(node.body, PREC.add)) +
      `\\,${join('d', symbolLatex(node.var))}`;
    case 'sum': case 'prod': return join(`\\${node.type}_{${symbolLatex(node.var)}=${toLatex(node.lower)}}^{${toLatex(node.upper)}}`,
      bodyLatex(node.body));
    case 'piecewise': {
      const [first] = node.cases;
      if (node.cases.length === 1 && !node.otherwise && first.value.type === 'num' && first.value.value === 1) {
        return `\\left\\{${conditionLatex(first.cond)}\\right\\}`;
      }
      const parts = node.cases.map(c => `${conditionLatex(c.cond)}:${toLatex(c.value)}`);
      if (node.otherwise) parts.push(toLatex(node.otherwise));
      return `\\left\\{${parts.join(',')}\\right\\}`;
    }
    case 'cmp': return node.args.slice(1).reduce((s, arg, k) => join(join(s, CMP_LATEX[node.ops[k]]), wrap(arg, PREC.add)),
      wrap(node.args[0], PREC.add));
    case 'and': return conditionLatex(node);
    case 'list': return `\\left[${node.items.map(toLatex).join(',')}\\right]`;
    case 'range': return `\\left[${rangeInner(node)}\\right]`;
    case 'point': return paren(node.items.map(toLatex).join(','));
    case 'index': return wrap(node.object, PREC.postfix) +
      `\\left[${node.index.type === 'range' ? rangeInner(node.index) : toLatex(node.index)}\\right]`;
    case 'member': return `${wrap(node.object, PREC.postfix)}.${node.name}`;
    case 'comprehension': return `\\left[${toLatex(node.body)}\\operatorname{for}` +
      `${node.bindings.map(b => `${symbolLatex(b.name)}=${toLatex(b.list)}`).join(',')}\\right]`;
    case 'regress': return join(wrap(node.left, PREC.add) + '\\sim', wrap(node.right, PREC.add));
    default: throw new Error(`Unknown AST node type: ${node.type}`);
  }
}

/**
 * Pure function. Desmos-like LaTeX display of a computed number: `digits` significant digits, trailing zeros dropped,
 * a\times10^{b} for very large or small magnitudes, "undefined" for NaN.
 *
 * @param {number} value
 * @param {number} [digits] - significant digits (1..100)
 * @returns {string}
 * @example formatNumber(1 / 3, 6) // '0.333333'
 * @example formatNumber(1e21) // '1\\times10^{21}'
 * @example formatNumber(-0) // '0'
 * @example formatNumber(NaN) // '\\mathrm{undefined}'
 */
export function formatNumber(value, digits = DEFAULT_DIGITS) {
  if (Number.isNaN(value)) return '\\mathrm{undefined}';
  if (value === 0) return '0';
  if (value < 0) return '-' + formatNumber(-value, digits);
  if (value === Infinity) return '\\infty';
  const [mantissa, exponentText] = value.toExponential(digits - 1).split('e');
  const exponent = Number(exponentText);
  if (exponent >= SCI_MAX_EXPONENT || exponent < SCI_MIN_EXPONENT) {
    return `${mantissa.includes('.') ? mantissa.replace(/\.?0+$/, '') : mantissa}\\times10^{${exponent}}`;
  }
  if (exponent >= digits) return String(Math.round(value));
  return String(Number(value.toPrecision(digits)));
}

/**
 * The abstract syntax tree shared by the parser (parse.js), the evaluator and compilers (evaluate.js, compile.js,
 * interval.js), calculus (derive.js) and the document engine (engine.js).
 *
 * Every node is a plain, JSON-serialisable object with a `type`. Nodes are immutable: transforms build new nodes.
 * This file is the contract between those modules; change it only together with all of them.
 *
 * Node types (fields):
 *   num         {value: number}                                   2, 0.5, 3e8 (literal; a minus sign is a `neg` node)
 *   sym         {name: string}                                    x, y, t, a_1, theta, pi, e, alpha, x_12
 *                 Names: Latin letters as is; Greek as their LaTeX name without the backslash (theta, alpha, pi, tau, phi);
 *                 subscripts joined with an underscore (a_{1} -> "a_1", x_{12} -> "x_12", a_{bc} -> "a_bc").
 *                 Constants pi, tau, e are syms; the evaluator knows them (a user may not redefine them).
 *   neg         {arg}                                             -x
 *   bin         {op: '+'|'-'|'*'|'/'|'^', left, right}            a + b, 2x (implicit product is '*'), x^2
 *   call        {name: string, args: node[], base?: node, prime?: number, power?: node}
 *                 Built-in or user function call. sin(x); \log_{2}(x) -> {name: 'log', args: [x], base: 2};
 *                 f'(x) -> {name: 'f', args: [x], prime: 1}; \sin^{2}x -> {name: 'sin', args: [x], power: 2}
 *                 (power is applied to the result; \sin^{-1} becomes name 'arcsin' instead).
 *                 \sqrt{x} -> sqrt; \sqrt[n]{x} -> {name: 'nthroot', args: [x, n]}; |x| -> abs; \lfloor x \rfloor -> floor;
 *                 \lceil x \rceil -> ceil; \binom{n}{k} -> nCr.
 *                 A single-letter name followed by parentheses, a(x + 1), is emitted as a call; the engine turns it
 *                 into a product when `a` is not a defined function (the parser cannot know).
 *   factorial   {arg}                                             n!
 *   deriv       {body, var: string, order: number}                \frac{d}{dx} body, \frac{d^{2}}{dx^{2}} body
 *   integral    {lower, upper, body, var: string}                 \int_{a}^{b} body \, dt  (definite only)
 *   sum         {var: string, lower, upper, body}                 \sum_{n=1}^{N} body
 *   prod        {var: string, lower, upper, body}                 \prod_{n=1}^{N} body
 *   piecewise   {cases: {cond, value}[], otherwise: node|null}    \left\{x<0: -x, x \ge 0: x^2, 5\right\}
 *                 A bare restriction \left\{0<x<2\right\} is one case with value num 1 and otherwise null
 *                 (undefined outside), so y = x^2 \left\{0<x<2\right\} is a product that is NaN outside.
 *   cmp         {ops: ('<'|'>'|'<='|'>='|'=')[], args: node[]}    chained: a < b <= c has ops ['<','<='], args [a,b,c]
 *                 Also the top-level form of every equation or inequality: y = x^2, f(x) = x^2, x^2 + y^2 < 4.
 *   and         {args: node[]}                                    conditions joined by commas inside piecewise conditions
 *   list        {items: node[]}                                   \left[1, 2, 3\right]
 *   range       {start, step: node|null, end}                     [1...10] (step null = 1); [1, 3, ..., 11] (step = 3 - 1)
 *   point       {items: [x, y]}                                   (a, b); a parenthesised pair is a point, never a call
 *   index       {object, index}                                   L[2] (1-based, like Desmos); L[2...4] has a range index
 *   member      {object, name: 'x'|'y'}                           P.x, P.y
 *   comprehension {body, bindings: {name: string, list}[]}       [(n, n^2) \operatorname{for} n = [1...10]]
 *   regress     {left, right}                                     y_1 \sim m x_1 + b (a regression model)
 *
 * Statement level: the parser returns one node for the whole expression row. The engine classifies it (definition,
 * function definition, explicit or implicit curve, inequality, point, parametric, polar, regression, value).
 *
 * Built-in function names the parser must recognise inside a run of plain letters (Desmos turns "mean" typed as letters
 * into the function; MathLive may also send \operatorname{mean} or \mathrm{mean}): see BUILTIN_NAMES.
 */

/**
 * Every built-in function name. The parser splits a run of letters greedily into these names (longest match first) and
 * single-letter variables: "xsinx" -> x * sin(x); "mean" -> mean; "arcsinh" -> arcsinh.
 */
export const BUILTIN_NAMES = [
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc',
  'arcsin', 'arccos', 'arctan', 'arccot', 'arcsec', 'arccsc',
  'sinh', 'cosh', 'tanh', 'coth', 'sech', 'csch',
  'arcsinh', 'arccosh', 'arctanh', 'arsinh', 'arcosh', 'artanh',
  'ln', 'log', 'exp', 'sqrt', 'cbrt', 'nthroot', 'abs', 'sign', 'sgn', 'floor', 'ceil', 'round', 'mod', 'frac',
  'min', 'max', 'gcd', 'lcm', 'nCr', 'nPr', 'factorial',
  'mean', 'median', 'total', 'length', 'stdev', 'var', 'sort', 'unique', 'join', 'count',
  'distance', 'midpoint', 'polygon', 'hypot', 'atan2',
];

/** Constant names the evaluator defines; users may not assign them. */
export const CONSTANT_NAMES = ['pi', 'tau', 'e'];

/**
 * Pure function. A number literal node.
 *
 * @param {number} value
 * @returns {{type: 'num', value: number}}
 * @example num(2) // {type: 'num', value: 2}
 */
export const num = value => ({type: 'num', value});

/**
 * Pure function. A symbol (variable) node.
 *
 * @param {string} name
 * @returns {{type: 'sym', name: string}}
 * @example sym('x') // {type: 'sym', name: 'x'}
 */
export const sym = name => ({type: 'sym', name});

/**
 * Pure function. A binary operation node.
 *
 * @param {'+'|'-'|'*'|'/'|'^'} op
 * @param {object} left
 * @param {object} right
 * @returns {object}
 * @example bin('*', num(2), sym('x')) // {type: 'bin', op: '*', left: {type: 'num', value: 2}, right: {type: 'sym', name: 'x'}}
 */
export const bin = (op, left, right) => ({type: 'bin', op, left, right});

/**
 * Pure function. A negation node.
 *
 * @param {object} arg
 * @returns {object}
 * @example neg(sym('x')) // {type: 'neg', arg: {type: 'sym', name: 'x'}}
 */
export const neg = arg => ({type: 'neg', arg});

/**
 * Pure function. A function call node.
 *
 * @param {string} name
 * @param {object[]} args
 * @param {object} [extra] - optional base, prime or power fields
 * @returns {object}
 * @example call('sin', [sym('x')]) // {type: 'call', name: 'sin', args: [{type: 'sym', name: 'x'}]}
 */
export const call = (name, args, extra = {}) => ({type: 'call', name, args, ...extra});

/**
 * Pure function. A (possibly chained) comparison node.
 *
 * @param {string[]} ops
 * @param {object[]} args - one more than ops
 * @returns {object}
 * @example cmp(['='], [sym('y'), sym('x')]) // {type: 'cmp', ops: ['='], args: [{type: 'sym', name: 'y'}, {type: 'sym', name: 'x'}]}
 */
export const cmp = (ops, args) => ({type: 'cmp', ops, args});

/**
 * Pure function. Calls `visit` on every node of the tree, parents before children.
 *
 * @param {object} node
 * @param {(node: object) => void} visit
 * @returns {void}
 * @example
 * const names = []; walk(bin('+', sym('a'), sym('b')), n => n.type === 'sym' && names.push(n.name)); names // ['a', 'b']
 */
export function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  for (const child of children(node)) walk(child, visit);
}

/**
 * Pure function. The direct child nodes of a node, in source order.
 *
 * @param {object} node
 * @returns {object[]}
 * @example children(bin('+', num(1), num(2))).length // 2
 * @example children(num(1)) // []
 */
export function children(node) {
  switch (node.type) {
    case 'num': case 'sym': return [];
    case 'neg': case 'factorial': return [node.arg];
    case 'bin': return [node.left, node.right];
    case 'call': return [...node.args, node.base, node.power].filter(Boolean);
    case 'deriv': return [node.body];
    case 'integral': return [node.lower, node.upper, node.body];
    case 'sum': case 'prod': return [node.lower, node.upper, node.body];
    case 'piecewise': return [...node.cases.flatMap(c => [c.cond, c.value]), node.otherwise].filter(Boolean);
    case 'cmp': case 'and': return node.args;
    case 'list': return node.items;
    case 'range': return [node.start, node.step, node.end].filter(Boolean);
    case 'point': return node.items;
    case 'index': return [node.object, node.index];
    case 'member': return [node.object];
    case 'comprehension': return [node.body, ...node.bindings.map(b => b.list)];
    case 'regress': return [node.left, node.right];
    default: throw new Error(`Unknown AST node type: ${node.type}`);
  }
}

/**
 * Pure function. The names of free symbols in a tree: symbols not bound by a sum, product, integral or comprehension
 * inside it. Function-call names are not symbols.
 *
 * @param {object} node
 * @returns {Set<string>}
 * @example [...freeSymbols(bin('*', sym('a'), sym('x')))] // ['a', 'x']
 * @example [...freeSymbols({type: 'sum', var: 'n', lower: num(1), upper: sym('N'), body: sym('n')})] // ['N']
 */
export function freeSymbols(node) {
  const out = new Set();
  const visit = (n, bound) => {
    if (n.type === 'sym') { if (!bound.has(n.name)) out.add(n.name); return; }
    if (n.type === 'sum' || n.type === 'prod' || n.type === 'integral') {
      visit(n.lower, bound); visit(n.upper, bound);
      visit(n.body, new Set([...bound, n.var]));
      return;
    }
    if (n.type === 'comprehension') {
      for (const b of n.bindings) visit(b.list, bound);
      visit(n.body, new Set([...bound, ...n.bindings.map(b => b.name)]));
      return;
    }
    if (n.type === 'deriv') { visit(n.body, bound); out.add(n.var); return; }
    for (const child of children(n)) visit(child, bound);
  };
  visit(node, new Set());
  return out;
}

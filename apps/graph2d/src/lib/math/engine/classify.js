/**
 * Statement classification: what one parsed expression row IS (a definition, a curve, a point, a regression ...).
 * Purely syntactic: it looks at the shape of the AST and which of x, y, theta occur, never at values.
 */
import {BUILTIN_NAMES, CONSTANT_NAMES, freeSymbols} from '../ast.js';

const BUILTINS = new Set(BUILTIN_NAMES);
const CONSTANTS = new Set(CONSTANT_NAMES);
const FLIPPED_OP = {'<': '>', '>': '<', '<=': '>=', '>=': '<=', '=': '='};
const POLAR_RADIUS = 'r';
const POLAR_ANGLE = 'theta';

/**
 * Pure function. Whether a tree is a plain number literal, with an optional minus sign.
 *
 * @param {object} node
 * @returns {boolean}
 * @example isNumberLiteral({type: 'neg', arg: {type: 'num', value: 2}}) // true
 * @example isNumberLiteral({type: 'sym', name: 'a'}) // false
 */
export const isNumberLiteral = node => node.type === 'num' || (node.type === 'neg' && node.arg.type === 'num');

/**
 * Pure function. The value of a number literal node (see isNumberLiteral).
 *
 * @param {object} node
 * @returns {number}
 * @example literalValue({type: 'neg', arg: {type: 'num', value: 2}}) // -2
 */
export const literalValue = node => (node.type === 'neg' ? -node.arg.value : node.value);

/**
 * Pure function. Classifies a parsed row.
 *
 * Kinds: `empty`, `regression` {left, right}, `function` {name, params, body}, `slider` {name, value} (a definition
 * whose right side is one number), `definition` {name, body}, `polar` {body, op}, `explicit` {axis, body, op},
 * `implicit` {conds: [{left, right, op}]}, `value` {body} (a number, point, list ... or a curve y = body when it has x).
 *
 * @param {object|null} ast - from parseLatex
 * @returns {object}
 * @example classifyStatement(parseLatex('y=x^2')).kind // 'explicit'
 * @example classifyStatement(parseLatex('a=2')).kind // 'slider'
 * @example classifyStatement(parseLatex('f(x)=x+1')).kind // 'function'
 * @example classifyStatement(parseLatex('x^2+y^2=4')).kind // 'implicit'
 * @example classifyStatement(parseLatex('r=\\sin 3\\theta')).kind // 'polar'
 */
export function classifyStatement(ast) {
  if (!ast) return {kind: 'empty'};
  if (ast.type === 'regress') return {kind: 'regression', left: ast.left, right: ast.right};
  if (ast.type === 'and') return classifyConditions(ast);  // 0<x<3 and y<x
  if (ast.type !== 'cmp') return {kind: 'value', body: ast};
  if (ast.args.length === 2) {
    const [left, right] = ast.args;
    const op = ast.ops[0];
    if (op === '=') {
      const named = classifyNamed(left, right);
      if (named) return named;
    }
    const sideless = classifyExplicit(left, right, op);
    if (sideless) return sideless;
  }
  const conds = ast.ops.map((op, i) => ({left: ast.args[i], right: ast.args[i + 1], op}));
  const free = freeSymbols(ast);
  if (!free.has('x') && !free.has('y')) return {kind: 'value', body: ast};
  return {kind: 'implicit', conds};
}

/**
 * Pure function. The comparisons of a chain or of conditions joined by "and", as one list of {left, right, op}.
 *
 * @param {object} node - a `cmp` or `and` node
 * @returns {object[]}
 * @example conditionsOf(parseLatex('0<x<3\\land y<x')).length // 3
 */
function conditionsOf(node) {
  if (node.type === 'and') return node.args.flatMap(conditionsOf);
  return node.ops.map((op, i) => ({left: node.args[i], right: node.args[i + 1], op}));
}

/**
 * Pure function. A row of conditions joined by "and": a region in x and y (implicit), or a plain true/false value when
 * it mentions neither.
 *
 * @param {object} ast - an `and` node
 * @returns {object}
 * @example classifyConditions(parseLatex('0<x<3\\land y<x')).kind // 'implicit'
 */
function classifyConditions(ast) {
  const free = freeSymbols(ast);
  if (!free.has('x') && !free.has('y')) return {kind: 'value', body: ast};
  return {kind: 'implicit', conds: conditionsOf(ast)};
}

/**
 * Pure function. `name(params) = body`, `name = value`, or `r = f(theta)`; null when the equation is none of these.
 *
 * @param {object} left
 * @param {object} right
 * @returns {object|null}
 * @example classifyNamed(parseLatex('a=2').args[0], parseLatex('a=2').args[1]).kind // 'slider'
 */
function classifyNamed(left, right) {
  if (left.type === 'call' && !BUILTINS.has(left.name) && !left.prime && !left.power && !left.base && left.args.length && left.args.every(a => a.type === 'sym')) {
    return {kind: 'function', name: left.name, params: left.args.map(a => a.name), body: right};
  }
  if (left.type !== 'sym' || CONSTANTS.has(left.name) || left.name === 'x' || left.name === 'y') return null;
  const free = freeSymbols(right);
  if (left.name === POLAR_RADIUS && free.has(POLAR_ANGLE)) return {kind: 'polar', body: right, op: '='};
  if (free.has('x') || free.has('y')) return null;
  if (isNumberLiteral(right)) return {kind: 'slider', name: left.name, value: literalValue(right)};
  return {kind: 'definition', name: left.name, body: right};
}

/**
 * Pure function. `y op f(x)` or `x op f(y)` (either side), or a polar inequality; null when neither side is the bare
 * variable or the other side still contains it.
 *
 * @param {object} left
 * @param {object} right
 * @param {string} op
 * @returns {object|null}
 * @example classifyExplicit({type: 'sym', name: 'y'}, {type: 'sym', name: 'x'}, '=').axis // 'x'
 */
function classifyExplicit(left, right, op) {
  for (const [variable, axis] of [['y', 'x'], ['x', 'y']]) {
    if (left.type === 'sym' && left.name === variable && !freeSymbols(right).has(variable)) return {kind: 'explicit', axis, body: right, op};
    if (right.type === 'sym' && right.name === variable && !freeSymbols(left).has(variable)) return {kind: 'explicit', axis, body: left, op: FLIPPED_OP[op]};
  }
  return null;
}

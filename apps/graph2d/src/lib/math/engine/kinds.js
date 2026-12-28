/**
 * Static kinds of lowered expressions: 'number', 'point', 'list' (of numbers), 'pointlist', 'bool', 'boollist',
 * 'polygon'. The compiler uses them to emit plain arithmetic where everything is a number, and the engine uses them to
 * classify rows and to split list-valued plots into one plot per element.
 */
import {num} from '../ast.js';
import {MathError, AGGREGATE_NAMES, SCALAR_NAMES, LIST_FUNCTION_NAMES} from '../builtins.js';

const LIST_OF = {number: 'list', point: 'pointlist', bool: 'boollist'};
const ELEMENT_OF = {list: 'number', pointlist: 'point', boollist: 'bool'};

/**
 * Pure function. Whether a kind is a list kind.
 *
 * @param {string} kind
 * @returns {boolean}
 * @example isListKind('pointlist') // true
 * @example isListKind('point') // false
 */
export const isListKind = kind => kind in ELEMENT_OF;

/**
 * Pure function. The element kind of a list kind (other kinds map to themselves).
 *
 * @param {string} kind
 * @returns {string}
 * @example elementKind('list') // 'number'
 */
export const elementKind = kind => ELEMENT_OF[kind] ?? kind;

/**
 * Pure function. The list kind with the given element kind, or the element kind itself when `isList` is false.
 *
 * @param {string} element
 * @param {boolean} isList
 * @returns {string}
 * @example listKind('point', true) // 'pointlist'
 */
const listKind = (element, isList) => (isList ? LIST_OF[element] : element);

/**
 * Pure function. The kind of a binary operation's result.
 *
 * @param {string} op
 * @param {string} a
 * @param {string} b
 * @returns {string}
 * @example binaryKind('*', 'number', 'pointlist') // 'pointlist'
 * @example binaryKind('+', 'list', 'number') // 'list'
 */
export function binaryKind(op, a, b) {
  const ea = elementKind(a), eb = elementKind(b);
  let e;
  if (ea === 'number' && eb === 'number') e = 'number';
  else if (ea === 'point' && eb === 'point' && (op === '+' || op === '-')) e = 'point';
  else if (op === '*' && ((ea === 'point' && eb === 'number') || (ea === 'number' && eb === 'point'))) e = 'point';
  else if (op === '/' && ea === 'point' && eb === 'number') e = 'point';
  else throw new MathError(ea === 'point' && eb === 'point' ? `Cannot use ${op} on two points` : `Cannot use ${op} here`);
  return listKind(e, isListKind(a) || isListKind(b));
}

/**
 * Pure function. The kind of a built-in call's result.
 *
 * @param {string} name - canonical name
 * @param {string[]} kinds - argument kinds
 * @returns {string}
 * @example callKind('sin', ['list']) // 'list'
 * @example callKind('mean', ['list']) // 'number'
 * @example callKind('midpoint', ['point', 'point']) // 'point'
 */
export function callKind(name, kinds) {
  const anyList = kinds.some(isListKind);
  const anyPoint = kinds.some(k => elementKind(k) === 'point');
  if (AGGREGATE_NAMES.has(name)) {
    if (anyPoint && name !== 'length') throw new MathError(`${name} expects numbers`);
    return 'number';
  }
  if (LIST_FUNCTION_NAMES.has(name)) {
    if (name === 'polygon') return 'polygon';
    if (name === 'distance' || name === 'midpoint') {
      if (kinds.length !== 2 || kinds.some(k => elementKind(k) !== 'point')) throw new MathError(`${name} expects two points`);
      return listKind(name === 'distance' ? 'number' : 'point', anyList);
    }
    return anyPoint ? 'pointlist' : 'list';
  }
  if (SCALAR_NAMES.has(name)) {
    if (anyPoint) throw new MathError(`${name} expects numbers`);
    return listKind('number', anyList);
  }
  throw new MathError(`Unknown function: ${name}`);
}

/**
 * Pure function. The kind of a lowered expression.
 *
 * @param {object} node
 * @param {(name: string) => string|undefined} lookup - kind of a free variable (undefined = not defined)
 * @returns {string}
 * @example kindOf(bin('*', sym('a'), sym('x')), n => (n === 'a' ? 'list' : 'number')) // 'list'
 */
export function kindOf(node, lookup) {
  const go = (n, bound) => {
    const sub = c => go(c, bound);
    switch (n.type) {
      case 'num': return 'number';
      case 'sym': {
        const kind = bound.get(n.name) ?? lookup(n.name);
        if (!kind) throw new MathError(`Undefined variable: ${n.name}`);
        return kind;
      }
      case 'neg': case 'factorial': {
        const k = sub(n.arg);
        if (n.type === 'factorial' && elementKind(k) !== 'number') throw new MathError('Factorial expects a number');
        if (elementKind(k) === 'bool') throw new MathError('Cannot negate a condition');
        return k;
      }
      case 'bin': return binaryKind(n.op, sub(n.left), sub(n.right));
      case 'call': return callKind(n.name, n.args.map(sub));
      case 'nderiv': case 'integral': {
        if (n.type === 'integral') { sub(n.lower); sub(n.upper); } else sub(n.at);
        const k = go(n.body, new Map([...bound, [n.var, 'number']]));
        if (k !== 'number') throw new MathError(`${n.type === 'integral' ? 'Integrals' : 'Derivatives'} need a number`);
        return 'number';
      }
      case 'sum': case 'prod': {
        sub(n.lower); sub(n.upper);
        const k = go(n.body, new Map([...bound, [n.var, 'number']]));
        return n.type === 'prod' ? binaryKind('*', k, k) : binaryKind('+', k, k);
      }
      case 'piecewise': {
        let anyList = false, element = null;
        for (const c of n.cases) anyList = sub(c.cond) === 'boollist' || anyList;
        for (const v of [...n.cases.map(c => c.value), n.otherwise].filter(Boolean)) {
          const k = sub(v);
          anyList = anyList || isListKind(k);
          if (element && element !== elementKind(k)) throw new MathError('Piecewise branches must have the same type');
          element = elementKind(k);
        }
        return listKind(element, anyList);
      }
      case 'cmp': {
        const ks = n.args.map(sub);
        if (ks.some(k => elementKind(k) !== 'number')) throw new MathError('Only numbers can be compared');
        return ks.some(isListKind) ? 'boollist' : 'bool';
      }
      case 'and': return n.args.map(sub).some(isListKind) ? 'boollist' : 'bool';
      case 'list': {
        const ks = n.items.map(sub);
        if (ks.some(k => isListKind(k))) throw new MathError('Nested lists are not allowed');
        if (ks.length && !ks.every(k => k === ks[0])) throw new MathError('A list cannot mix numbers and points');
        if (ks.length && ks[0] !== 'number' && ks[0] !== 'point') throw new MathError('Lists hold numbers or points');
        return ks[0] === 'point' ? 'pointlist' : 'list';
      }
      case 'range': {
        if ([n.start, n.step, n.end].filter(Boolean).some(c => sub(c) !== 'number')) {
          throw new MathError('Range bounds must be numbers');
        }
        return 'list';
      }
      case 'point': {
        const ks = n.items.map(sub);
        if (ks.length !== 2 || ks.some(k => elementKind(k) !== 'number')) throw new MathError('Points need two numbers');
        return listKind('point', ks.some(isListKind));
      }
      case 'index': {
        const object = sub(n.object), index = sub(n.index);
        if (!isListKind(object)) throw new MathError('Only lists can be indexed');
        return isListKind(index) ? object : elementKind(object);
      }
      case 'member': {
        const k = sub(n.object);
        if (elementKind(k) !== 'point') throw new MathError('.x and .y need a point');
        return listKind('number', isListKind(k));
      }
      case 'comprehension': {
        const inner = new Map(bound);
        for (const b of n.bindings) {
          const k = sub(b.list);
          if (!isListKind(k)) throw new MathError('Comprehension bindings must be lists');
          inner.set(b.name, elementKind(k));
        }
        const k = go(n.body, inner);
        if (isListKind(k)) throw new MathError('Nested lists are not allowed');
        return listKind(k, true);
      }
      default: throw new Error(`kindOf: unexpected node type ${n.type}`);
    }
  };
  return go(node, new Map());
}

/**
 * Pure function. The i-th element (0-based) of a list-valued expression as a tree, pushing the indexing down to the
 * list leaves so each element compiles to plain scalar code: ([1,2,3]·x)[1] -> 2·x, (a·x)[i] -> a[i+1]·x.
 * Non-list subtrees are kept (they broadcast). Subtrees it cannot push into get an index node.
 *
 * @param {object} node
 * @param {number} i
 * @param {(name: string) => string|undefined} lookup - kind of a free variable
 * @returns {object}
 * @example elementAt(bin('*', {type: 'list', items: [num(1), num(2)]}, sym('x')), 1, () => 'number') // 2·x
 */
export function elementAt(node, i, lookup) {
  const go = n => {
    const kind = kindOf(n, lookup);
    if (!isListKind(kind)) return n;
    switch (n.type) {
      case 'list': return n.items[i];
      case 'neg': case 'factorial': return {...n, arg: go(n.arg)};
      case 'bin': return {...n, left: go(n.left), right: go(n.right)};
      case 'point': return {...n, items: n.items.map(go)};
      case 'call':
        if (SCALAR_NAMES.has(n.name)) return {...n, args: n.args.map(go)};
        return {type: 'index', object: n, index: num(i + 1)};
      default: return {type: 'index', object: n, index: num(i + 1)};
    }
  };
  return go(node);
}

/**
 * Lowering: rewrites a parsed AST into the smaller "core" tree that evaluate.js, compile.js and interval.js run.
 *
 * - User-defined functions are inlined (bodies substituted for calls; recursion is an error).
 * - Derivatives (d/dx, f'(x), sin'(x)) become symbolic derivatives via derive.js. When that is impossible the node becomes
 *   an internal `nderiv` node {var, order, body, at}: the numerical derivative of body (a function of var) at `at`.
 *   `nderiv` binds `var` in `body`, like a sum binds its index. It never leaves the engine modules.
 * - Function aliases are canonicalised (sgn -> sign), log_b(x) becomes ln(x)/ln(b), \sin^2 x becomes (sin x)^2,
 *   factorial calls become factorial nodes.
 * - In degrees mode every trig call is rewritten to radians explicitly (sin(u) -> sin(u·π/180), arcsin(u) ->
 *   arcsin(u)·180/π), so everything downstream (including symbolic derivatives) works in radians only.
 * - A call to a name that is neither a user function nor a built-in, a(x + 1), becomes the product a·(x + 1)
 *   (the parser cannot know whether `a` is a function).
 */
import {num, sym, bin, call, BUILTIN_NAMES} from '../ast.js';
import {derivative, mapChildren} from '../derive.js';
import {MathError, FUNCTION_ALIASES, ANGLE_INPUT_FUNCTIONS, ANGLE_OUTPUT_FUNCTIONS} from '../builtins.js';

const BUILTINS = new Set(BUILTIN_NAMES);
const BINDERS = new Set(['sum', 'prod', 'integral', 'nderiv']);
const RADIANS_PER_DEGREE = () => bin('/', sym('pi'), num(180));
const DEGREES_PER_RADIAN = () => bin('/', num(180), sym('pi'));

/**
 * Pure function. A copy of `node` with `f` applied to each direct child (core and internal node types).
 *
 * @param {object} node
 * @param {(child: object) => object} f
 * @returns {object}
 * @example mapNode(bin('+', sym('x'), sym('y')), () => num(1)) // bin('+', num(1), num(1))
 */
export function mapNode(node, f) {
  if (node.type === 'nderiv') return {...node, body: f(node.body), at: f(node.at)};
  return mapChildren(node, f);
}

/**
 * Pure function. The direct children of a node, including internal `nderiv` nodes.
 *
 * @param {object} node
 * @returns {object[]}
 * @example nodeChildren(bin('+', sym('x'), num(1))).length // 2
 */
export function nodeChildren(node) {
  const out = [];
  mapNode(node, c => { out.push(c); return c; });
  return out;
}

const FREE_CACHE = new WeakMap();

/**
 * Pure function. Free symbol names of a (lowered or parsed) tree. Sums, products, integrals, comprehensions and nderiv
 * bind their variables; a parsed `deriv` node depends on its variable. Results are memoised per node object.
 *
 * @param {object} node
 * @returns {Set<string>}
 * @example [...freeVars(bin('*', sym('a'), sym('x')))] // ['a', 'x']
 * @example [...freeVars({type: 'nderiv', var: 'x', order: 1, body: sym('x'), at: num(2)})] // []
 */
export function freeVars(node) {
  let out = FREE_CACHE.get(node);
  if (out) return out;
  out = new Set();
  const addAll = (set, except) => { for (const v of set) if (!except || !except.has(v)) out.add(v); };
  if (node.type === 'sym') out.add(node.name);
  else if (BINDERS.has(node.type)) {
    for (const k of ['lower', 'upper', 'at']) if (node[k]) addAll(freeVars(node[k]));
    addAll(freeVars(node.body), new Set([node.var]));
  } else if (node.type === 'comprehension') {
    for (const b of node.bindings) addAll(freeVars(b.list));
    addAll(freeVars(node.body), new Set(node.bindings.map(b => b.name)));
  } else {
    for (const c of nodeChildren(node)) addAll(freeVars(c));
    if (node.type === 'deriv') out.add(node.var);
  }
  FREE_CACHE.set(node, out);
  return out;
}

/**
 * Pure function. A name based on `base` that is not in `taken`.
 *
 * @param {string} base
 * @param {Set<string>} taken
 * @returns {string}
 * @example freshName('n', new Set(['n', 'n_1'])) // 'n_2'
 */
export function freshName(base, taken) {
  let k = 1;
  while (taken.has(`${base}_${k}`)) k++;
  return `${base}_${k}`;
}

/**
 * Pure function. Simultaneous, capture-avoiding substitution of symbols (bound variables that would capture a free
 * symbol of a replacement are renamed).
 *
 * @param {object} node
 * @param {Map<string, object>} replacements
 * @returns {object}
 * @example substituteAll(bin('-', sym('x'), sym('y')), new Map([['x', sym('y')], ['y', sym('x')]])) // y - x
 */
export function substituteAll(node, replacements) {
  if (!replacements.size) return node;
  const free = freeVars(node);
  const active = new Map([...replacements].filter(([name]) => free.has(name)));
  if (!active.size) return node;
  if (node.type === 'sym') return active.get(node.name);
  const replacementFree = new Set([...active.values()].flatMap(r => [...freeVars(r)]));
  const rebind = (names, body) => {
    // Bound names shadow replacements; bound names that would capture a replacement's symbol are renamed first.
    const inner = new Map([...active].filter(([name]) => !names.includes(name)));
    const renamed = names.map(name => {
      if (!replacementFree.has(name)) return name;
      return freshName(name, new Set([...freeVars(body), ...replacementFree, ...names]));
    });
    const renames = new Map(names.flatMap((name, i) => (renamed[i] === name ? [] : [[name, sym(renamed[i])]])));
    return {names: renamed, body: substituteAll(substituteAll(body, renames), inner)};
  };
  if (BINDERS.has(node.type)) {
    const out = {...node};
    for (const k of ['lower', 'upper', 'at']) if (node[k]) out[k] = substituteAll(node[k], active);
    const {names, body} = rebind([node.var], node.body);
    return {...out, var: names[0], body};
  }
  if (node.type === 'comprehension') {
    const bindingLists = node.bindings.map(b => substituteAll(b.list, active));
    const {names, body} = rebind(node.bindings.map(b => b.name), node.body);
    return {...node, body, bindings: names.map((name, i) => ({name, list: bindingLists[i]}))};
  }
  return mapNode(node, c => substituteAll(c, active));
}

/**
 * Pure function. Whether a tree contains an internal nderiv node.
 *
 * @param {object} node
 * @returns {boolean}
 * @example hasNumericDerivative(sym('x')) // false
 */
function hasNumericDerivative(node) {
  return node.type === 'nderiv' || nodeChildren(node).some(hasNumericDerivative);
}

/**
 * Pure function. The order-th derivative of a lowered tree in `varName`: symbolic when derive.js can, otherwise an
 * nderiv node evaluated at the variable itself.
 *
 * @param {object} node
 * @param {string} varName
 * @param {number} order
 * @returns {object}
 * @example differentiateLowered(bin('^', sym('x'), num(2)), 'x', 1) // 2x
 */
export function differentiateLowered(node, varName, order) {
  const fallback = () => ({type: 'nderiv', var: varName, order, body: node, at: sym(varName)});
  if (hasNumericDerivative(node)) return fallback();
  let out = node;
  try {
    for (let k = 0; k < order; k++) out = derivative(out, varName);
  } catch (error) {
    // derive.js reports what it has no rule for with this message; anything else is a bug and propagates.
    if (!String(error.message).startsWith('Cannot differentiate')) throw error;
    return fallback();
  }
  return out;
}

/**
 * Pure function. Lowers a parsed AST to the core tree (see the file comment).
 *
 * @param {object} node
 * @param {{functions?: Object<string, {params: string[], body: object}>, degrees?: boolean}} [env]
 * @returns {object}
 * @example lower(call('f', [num(3)]), {functions: {f: {params: ['x'], body: bin('^', sym('x'), num(2))}}}) // 3^2
 * @example lower(call('a', [sym('x')])) // a·x (a is not a function)
 */
export function lower(node, env = {}) {
  const functions = env.functions ?? {};
  const degrees = env.degrees ?? false;
  const bodies = new Map();

  const functionBody = (name, stack) => {
    if (stack.includes(name)) throw new MathError(`Recursive function: ${[...stack, name].join(' → ')}`);
    if (!bodies.has(name)) bodies.set(name, go(functions[name].body, [...stack, name]));
    return bodies.get(name);
  };

  const builtinCall = (name, args) => {
    if (name === 'factorial') return {type: 'factorial', arg: args[0]};
    if (!degrees) return call(name, args);
    if (ANGLE_INPUT_FUNCTIONS.has(name)) return call(name, [bin('*', args[0], RADIANS_PER_DEGREE())]);
    if (ANGLE_OUTPUT_FUNCTIONS.has(name)) return bin('*', call(name, args), DEGREES_PER_RADIAN());
    return call(name, args);
  };

  const lowerCall = (n, stack) => {
    const args = n.args.map(a => go(a, stack));
    let out;
    if (Object.hasOwn(functions, n.name)) {
      const {params} = functions[n.name];
      if (args.length !== params.length) {
        throw new MathError(`${n.name} takes ${params.length} argument${params.length === 1 ? '' : 's'}`);
      }
      let body = functionBody(n.name, stack);
      if (n.prime) {
        if (params.length !== 1) throw new MathError(`${n.name}' needs a function of one variable`);
        body = differentiateLowered(body, params[0], n.prime);
      }
      out = substituteAll(body, new Map(params.map((p, i) => [p, args[i]])));
    } else if (BUILTINS.has(n.name)) {
      const name = FUNCTION_ALIASES[n.name] ?? n.name;
      if (name === 'log' && n.base) {
        out = bin('/', call('ln', args), call('ln', [go(n.base, stack)]));
      } else if (n.prime) {
        if (args.length !== 1) throw new MathError(`${n.name}' needs one argument`);
        const t = freshName('t', freeVars(args[0]));
        const body = differentiateLowered(builtinCall(name, [sym(t)]), t, n.prime);
        out = substituteAll(body, new Map([[t, args[0]]]));
      } else {
        out = builtinCall(name, args);
      }
    } else {
      if (n.prime) throw new MathError(`Unknown function: ${n.name}`);
      if (args.length > 2 || args.length === 0) throw new MathError(`Unknown function: ${n.name}`);
      const factor = args.length === 1 ? args[0] : {type: 'point', items: args};
      out = bin('*', sym(n.name), factor);
    }
    return n.power ? bin('^', out, go(n.power, stack)) : out;
  };

  const go = (n, stack) => {
    switch (n.type) {
      case 'num': case 'sym': return n;
      case 'call': return lowerCall(n, stack);
      case 'deriv': return differentiateLowered(go(n.body, stack), n.var, n.order);
      case 'regress': throw new Error('A regression is a statement, not an expression; the engine splits it');
      default: return mapNode(n, c => go(c, stack));
    }
  };
  return go(node, []);
}

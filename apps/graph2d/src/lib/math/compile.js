/**
 * The fast path for plotting: compiles an AST into a real JS function via `new Function`.
 *
 * Parameters (x, y, t, ...) become JS arguments. Every other variable is read from a shared mutable `scope` object at
 * call time (s["a"]), so a slider change only updates scope values and nothing recompiles. Where the static kinds
 * (engine/kinds.js) say everything is a number the generated code is plain arithmetic and Math calls; lists and points
 * go through the broadcasting helpers of builtins.js. User functions are inlined and derivatives taken symbolically by
 * engine/lower.js before code generation.
 */
import * as B from './builtins.js';
import {integrate} from './numeric.js';
import {CONSTANTS, literalOddFraction} from './evaluate.js';
import {lower} from './engine/lower.js';
import {kindOf, binaryKind, callKind, isListKind, elementKind} from './engine/kinds.js';

const F = B.scalarFunctions(false);
const N = {integrate};

/** Scalar built-ins with a direct Math equivalent (radians; lowering already converted degrees). */
const MATH_DIRECT = {
  sin: 'Math.sin', cos: 'Math.cos', tan: 'Math.tan', arcsin: 'Math.asin', arccos: 'Math.acos',
  sinh: 'Math.sinh', cosh: 'Math.cosh', tanh: 'Math.tanh', arcsinh: 'Math.asinh', arccosh: 'Math.acosh',
  arctanh: 'Math.atanh', ln: 'Math.log', log: 'Math.log10', exp: 'Math.exp', sqrt: 'Math.sqrt', cbrt: 'Math.cbrt',
  abs: 'Math.abs', sign: 'Math.sign', floor: 'Math.floor', ceil: 'Math.ceil', atan2: 'Math.atan2',
};
const COMPARE_JS = {'<': '<', '>': '>', '<=': '<=', '>=': '>=', '=': '==='};
const CONSTANT_JS = {pi: 'Math.PI', tau: '(2*Math.PI)', e: 'Math.E'};

/**
 * Pure function. The JS identifier for a math variable name.
 *
 * @param {string} name
 * @returns {string}
 * @example mangle('a_1') // 'v_a_1'
 */
export function mangle(name) {
  return 'v_' + name.replace(/[^A-Za-z0-9_]/g, c => `$${c.charCodeAt(0)}`);
}

/**
 * Pure function. The JS source of a number literal.
 *
 * @param {number} value
 * @returns {string}
 * @example numberSource(2.5) // '2.5'
 * @example numberSource(-1) // '(-1)'
 */
function numberSource(value) {
  return value < 0 || Object.is(value, -0) ? `(${value})` : String(value);
}

/**
 * Query. The default kind lookup for a scope: kinds of the current scope values and constants. Reads `scope`.
 *
 * @param {object} scope
 * @returns {(name: string) => string|undefined}
 * @example scopeKinds({a: [1, 2]})('a') // 'list'
 */
export function scopeKinds(scope) {
  return name => {
    if (scope[name] !== undefined) return B.kindOfValue(scope[name]);
    return Object.hasOwn(CONSTANTS, name) ? 'number' : undefined;
  };
}

/**
 * Pure function. Generates the JS expression source for a lowered tree.
 *
 * @param {object} node - lowered tree
 * @param {string[]} params
 * @param {(name: string) => string|undefined} lookup - kinds of non-parameter variables
 * @returns {{code: string, kind: string}}
 * @example generate(bin('*', sym('a'), sym('x')), ['x'], () => 'number').code // '(s["a"]*v_x)'
 */
export function generate(node, params, lookup) {
  let counter = 0;
  const fresh = () => `$${counter++}`;

  const gen = (n, locals) => {
    const sub = c => gen(c, locals);
    const withLocal = (name, kind) => {
      const id = `${mangle(name)}${fresh()}`;
      return {id, locals: new Map([...locals, [name, {id, kind}]])};
    };
    switch (n.type) {
      case 'num': return {code: numberSource(n.value), kind: 'number'};
      case 'sym': {
        const local = locals.get(n.name);
        if (local) return {code: local.id, kind: local.kind};
        // Constants cannot be redefined, so they come before scope values.
        if (Object.hasOwn(CONSTANT_JS, n.name)) return {code: CONSTANT_JS[n.name], kind: 'number'};
        const kind = lookup(n.name);
        if (kind) return {code: `s[${JSON.stringify(n.name)}]`, kind};
        throw new B.MathError(`Undefined variable: ${n.name}`);
      }
      case 'neg': {
        const a = sub(n.arg);
        if (elementKind(a.kind) === 'bool') throw new B.MathError('Cannot negate a condition');
        return a.kind === 'number' ? {code: `(-${a.code})`, kind: 'number'} : {code: `B.negate(${a.code})`, kind: a.kind};
      }
      case 'factorial': {
        const a = sub(n.arg);
        if (elementKind(a.kind) !== 'number') throw new B.MathError('Factorial expects a number');
        return a.kind === 'number' ? {code: `F.factorial(${a.code})`, kind: 'number'}
          : {code: `B.broadcast(F.factorial, [${a.code}])`, kind: a.kind};
      }
      case 'bin': {
        const a = sub(n.left), b = sub(n.right);
        const kind = binaryKind(n.op, a.kind, b.kind);
        const fraction = n.op === '^' && literalOddFraction(n.right);
        if (fraction) {
          if (a.kind === 'number') return {code: `B.rationalPower(${a.code}, ${fraction.p}, ${fraction.q})`, kind};
          return {code: `B.rationalPowerValue(${a.code}, ${fraction.p}, ${fraction.q})`, kind};
        }
        if (kind !== 'number') return {code: `B.binary(${JSON.stringify(n.op)}, ${a.code}, ${b.code})`, kind};
        if (n.op === '^') return {code: `Math.pow(${a.code}, ${b.code})`, kind};
        return {code: `(${a.code}${n.op}${b.code})`, kind};
      }
      case 'call': {
        const args = n.args.map(sub);
        const kind = callKind(n.name, args.map(a => a.kind));
        const codes = args.map(a => a.code).join(', ');
        const allNumbers = args.every(a => a.kind === 'number');
        if (allNumbers && kind === 'number') {
          if (MATH_DIRECT[n.name]) return {code: `${MATH_DIRECT[n.name]}(${codes})`, kind};
          if ((n.name === 'min' || n.name === 'max') && args.length) return {code: `Math.${n.name}(${codes})`, kind};
          if (n.name === 'arctan' && args.length === 1) return {code: `Math.atan(${codes})`, kind};
          if (B.SCALAR_NAMES.has(n.name) && !B.AGGREGATE_NAMES.has(n.name)) return {code: `F.${n.name}(${codes})`, kind};
        }
        return {code: `B.callBuiltin(${JSON.stringify(n.name)}, [${codes}], false)`, kind};
      }
      case 'nderiv': {
        const at = sub(n.at);
        const {id, locals: inner} = withLocal(n.var, 'number');
        const body = gen(n.body, inner);
        if (body.kind !== 'number') throw new B.MathError('Derivatives need a number');
        const f = `((${id}) => ${body.code})`;
        if (at.kind === 'number') return {code: `B.numericDerivative(${f}, ${at.code}, ${n.order})`, kind: 'number'};
        if (at.kind !== 'list') throw new B.MathError('Derivatives need a number');
        return {code: `B.broadcast(u => B.numericDerivative(${f}, u, ${n.order}), [${at.code}])`, kind: 'list'};
      }
      case 'integral': {
        const lo = sub(n.lower), hi = sub(n.upper);
        const {id, locals: inner} = withLocal(n.var, 'number');
        const body = gen(n.body, inner);
        if (body.kind !== 'number') throw new B.MathError('Integrals need a number');
        const f = `((${id}) => ${body.code})`;
        if (lo.kind === 'number' && hi.kind === 'number') {
          return {code: `N.integrate(${f}, ${lo.code}, ${hi.code})`, kind: 'number'};
        }
        if ([lo, hi].some(b => b.kind !== 'number' && b.kind !== 'list')) throw new B.MathError('A bound must be a number');
        return {code: `B.broadcast((a, b) => N.integrate(${f}, a, b), [${lo.code}, ${hi.code}])`, kind: 'list'};
      }
      case 'sum': case 'prod': {
        const lo = sub(n.lower), hi = sub(n.upper);
        if (lo.kind !== 'number' || hi.kind !== 'number') throw new B.MathError('Sum bounds must be numbers');
        const {id, locals: inner} = withLocal(n.var, 'number');
        const body = gen(n.body, inner);
        const op = n.type === 'sum' ? '+' : '*';
        const kind = binaryKind(op, body.kind, body.kind);
        const [a, b, acc, end] = [fresh(), fresh(), fresh(), fresh()];
        const step = body.kind === 'number' ? `${acc} ${op}= ${body.code};` : `${acc} = B.binary("${op}", ${acc}, ${body.code});`;
        const code = `((${a}, ${b}) => { let ${acc} = ${op === '+' ? 0 : 1}; `
          + `for (let ${id} = Math.round(${a}), ${end} = Math.round(${b}); ${id} <= ${end}; ${id}++) ${step} `
          + `return ${acc}; })(${lo.code}, ${hi.code})`;
        return {code, kind};
      }
      case 'piecewise': {
        const kind = kindOf(n, name => locals.get(name)?.kind ?? lookup(name));
        const conds = n.cases.map(c => sub(c.cond));
        const values = n.cases.map(c => sub(c.value));
        const otherwise = n.otherwise && sub(n.otherwise);
        if (!isListKind(kind)) {
          const fallback = otherwise ? otherwise.code : kind === 'point' ? 'new B.Point(NaN, NaN)' : 'NaN';
          const chain = conds.map((c, i) => `${c.code} ? ${values[i].code} : `).join('');
          return {code: `(${chain}${fallback})`, kind};
        }
        const codes = list => list.map(x => x.code).join(', ');
        return {code: `B.piecewise([${codes(conds)}], [${codes(values)}], ${otherwise ? otherwise.code : 'undefined'})`, kind};
      }
      case 'cmp': {
        const args = n.args.map(sub);
        if (args.some(a => elementKind(a.kind) !== 'number')) throw new B.MathError('Only numbers can be compared');
        if (args.every(a => a.kind === 'number')) {
          const links = n.ops.map((op, i) => `${args[i].code} ${COMPARE_JS[op]} ${args[i + 1].code}`);
          return {code: `(${links.join(' && ')})`, kind: 'bool'};
        }
        return {code: `B.compare(${JSON.stringify(n.ops)}, [${args.map(a => a.code).join(', ')}])`, kind: 'boollist'};
      }
      case 'and': {
        const args = n.args.map(sub);
        if (args.every(a => a.kind === 'bool')) return {code: `(${args.map(a => a.code).join(' && ')})`, kind: 'bool'};
        return {code: `B.and([${args.map(a => a.code).join(', ')}])`, kind: 'boollist'};
      }
      case 'list': {
        const kind = kindOf(n, name => locals.get(name)?.kind ?? lookup(name));
        return {code: `[${n.items.map(i => sub(i).code).join(', ')}]`, kind};
      }
      case 'range': {
        const parts = [n.start, n.step, n.end].map(c => (c ? sub(c) : {code: 'null', kind: 'number'}));
        if (parts.some(p => p.kind !== 'number')) throw new B.MathError('Range bounds must be numbers');
        return {code: `B.range(${parts.map(p => p.code).join(', ')})`, kind: 'list'};
      }
      case 'point': {
        const [x, y] = n.items.map(sub);
        const kind = kindOf(n, name => locals.get(name)?.kind ?? lookup(name));
        if (kind === 'point') return {code: `new B.Point(${x.code}, ${y.code})`, kind};
        return {code: `B.makePoint(${x.code}, ${y.code})`, kind};
      }
      case 'index': {
        const kind = kindOf(n, name => locals.get(name)?.kind ?? lookup(name));
        return {code: `B.index(${sub(n.object).code}, ${sub(n.index).code})`, kind};
      }
      case 'member': {
        const object = sub(n.object);
        const kind = kindOf(n, name => locals.get(name)?.kind ?? lookup(name));
        if (object.kind === 'point') return {code: `(${object.code}).${n.name}`, kind};
        return {code: `B.member(${object.code}, ${JSON.stringify(n.name)})`, kind};
      }
      case 'comprehension': {
        const kind = kindOf(n, name => locals.get(name)?.kind ?? lookup(name));
        const lists = n.bindings.map(b => sub(b.list));
        const inner = new Map(locals);
        const ids = n.bindings.map((b, i) => {
          const id = `${mangle(b.name)}${fresh()}`;
          inner.set(b.name, {id, kind: elementKind(lists[i].kind)});
          return id;
        });
        const body = gen(n.body, inner);
        return {code: `B.comprehension((${ids.join(', ')}) => ${body.code}, [${lists.map(l => l.code).join(', ')}])`, kind};
      }
      default: throw new Error(`compile: unexpected node type ${n.type}`);
    }
  };
  const locals = new Map(params.map(p => [p, {id: mangle(p), kind: 'number'}]));
  return gen(node, locals);
}

/**
 * Near-pure function (the result reads the mutable `scope` object at call time). Compiles a lowered tree.
 *
 * @param {object} lowered - tree from engine/lower.js
 * @param {string[]} params
 * @param {object} scope - shared mutable values object read at call time
 * @param {(name: string) => string|undefined} [lookup] - kinds of scope variables (default: from current values)
 * @returns {{fn: Function, kind: string, source: string}}
 * @example compileLowered(bin('+', sym('x'), sym('a')), ['x'], {a: 1}).fn(2) // 3
 */
export function compileLowered(lowered, params, scope, lookup = scopeKinds(scope)) {
  const {code, kind} = generate(lowered, params, lookup);
  const source = `"use strict"; return function compiled(${params.map(mangle).join(', ')}) { return ${code}; };`;
  const fn = new Function('s', 'B', 'F', 'N', source)(scope, B, F, N);
  return {fn, kind, source};
}

/**
 * Near-pure function (reads the mutable scope at call time). Compiles a number-valued AST into a fast function.
 * Throws MathError when the expression is not a number (a list, a point) or a variable is undefined.
 *
 * @param {object} node - parsed AST
 * @param {string[]} params
 * @param {{scope?: object, functions?: object, degrees?: boolean}} [env]
 * @returns {(...args: number[]) => number}
 * @example compileScalar(bin('*', call('sin', [sym('x')]), sym('x')), ['x'])(Math.PI / 2) // 1.5707963267948966
 * @example const scope = {a: 2}; const f = compileScalar(bin('*', sym('a'), sym('x')), ['x'], {scope}); scope.a = 3; f(2) // 6
 */
export function compileScalar(node, params, env = {}) {
  const {fn, kind} = compileLowered(lower(node, env), params, env.scope ?? {});
  if (kind !== 'number') throw new B.MathError(`Expected a number but got a ${kind}`);
  return fn;
}

/**
 * Near-pure function (reads the mutable scope at call time). Compiles an AST of any kind (lists, points too).
 *
 * @param {object} node - parsed AST
 * @param {string[]} params
 * @param {{scope?: object, functions?: object, degrees?: boolean}} [env]
 * @returns {(...args: number[]) => *}
 * @example compileValue({type: 'list', items: [sym('x'), num(2)]}, ['x'])(5) // [5, 2]
 */
export function compileValue(node, params, env = {}) {
  return compileLowered(lower(node, env), params, env.scope ?? {}).fn;
}

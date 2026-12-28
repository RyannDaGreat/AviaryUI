// Expression language: tokenizer, parser, inliner, JS code generation and LaTeX output.
// Pure module (no DOM) so it can also run inside the implicit-surface worker.

export class ExprError extends Error {
  constructor(msg, extra) {
    super(msg);
    if (extra) Object.assign(this, extra);
  }
}

const GREEK = {
  α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'epsilon', ζ: 'zeta', η: 'eta', θ: 'theta', ι: 'iota',
  κ: 'kappa', λ: 'lambda', μ: 'mu', ν: 'nu', ξ: 'xi', π: 'pi', ρ: 'rho', σ: 'sigma', τ: 'tau', υ: 'upsilon',
  φ: 'phi', χ: 'chi', ψ: 'psi', ω: 'omega', Γ: 'Gamma', Δ: 'Delta', Θ: 'Theta', Λ: 'Lambda', Σ: 'Sigma',
  Φ: 'Phi', Ψ: 'Psi', Ω: 'Omega',
};
export const GREEK_NAMES = new Set(Object.values(GREEK).concat(['varphi', 'vartheta']));

export const FREE_VARS = ['x', 'y', 'z', 'u', 'v', 't', 's', 'r', 'theta', 'phi', 'rho'];
export const CONSTS = { pi: Math.PI, tau: Math.PI * 2, e: Math.E };
export const RESERVED = new Set([...FREE_VARS, ...Object.keys(CONSTS), 'in']);

// ---------- math library ----------
function hash3(ix, iy, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}
function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function noise(x, y = 0, z = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = fade(x - ix), fy = fade(y - iy), fz = fade(z - iz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), fx), l(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), fx), fy),
    l(l(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), fx), l(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), fx), fy),
    fz
  );
}
function gammaFn(x) {
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gammaFn(1 - x));
  x -= 1;
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  let a = c[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
  return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * a;
}
function erf(x) {
  const s = Math.sign(x); x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}

export const F = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
  exp: Math.exp, ln: Math.log, log: Math.log10, log2: Math.log2, sqrt: Math.sqrt, cbrt: Math.cbrt,
  abs: Math.abs, sign: Math.sign, floor: Math.floor, ceil: Math.ceil, round: Math.round,
  frac: (x) => x - Math.floor(x),
  min: Math.min, max: Math.max, pow: Math.pow,
  mod: (a, b) => a - b * Math.floor(a / b),
  hypot: Math.hypot,
  clamp: (x, a, b) => Math.min(Math.max(x, a), b),
  mix: (a, b, t) => a + (b - a) * t,
  step: (e, x) => (x < e ? 0 : 1),
  smoothstep: (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); },
  sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => 1 / Math.tan(x),
  sinc: (x) => (x === 0 ? 1 : Math.sin(x) / x),
  deg: (x) => (x * 180) / Math.PI, rad: (x) => (x * Math.PI) / 180,
  gamma: gammaFn, erf,
  noise,
  sq: (x) => x * x,
  if: null,
};

// [min,max] argument counts
const ARITY = {
  sin: [1, 1], cos: [1, 1], tan: [1, 1], asin: [1, 1], acos: [1, 1], atan: [1, 1], atan2: [2, 2], sinh: [1, 1],
  cosh: [1, 1], tanh: [1, 1], asinh: [1, 1], acosh: [1, 1], atanh: [1, 1], exp: [1, 1], ln: [1, 1], log: [1, 1],
  log2: [1, 1], sqrt: [1, 1], cbrt: [1, 1], abs: [1, 1], sign: [1, 1], floor: [1, 1], ceil: [1, 1], round: [1, 1],
  frac: [1, 1], min: [1, 9], max: [1, 9], pow: [2, 2], mod: [2, 2], hypot: [1, 9], clamp: [3, 3], mix: [3, 3],
  step: [2, 2], smoothstep: [3, 3], sec: [1, 1], csc: [1, 1], cot: [1, 1], sinc: [1, 1], deg: [1, 1], rad: [1, 1],
  gamma: [1, 1], erf: [1, 1], noise: [1, 3], sq: [1, 1], if: [3, 3],
};
export const BUILTIN_FUNCS = new Set(Object.keys(ARITY));
// Names handled structurally (not numeric functions)
export const SPECIAL_FUNCS = new Set(['cyl', 'sph', 'polar', 'field', 'ode', 'tube', 'line', 'points', 'arrow']);
export const ALL_FUNC_NAMES = new Set([...BUILTIN_FUNCS, ...SPECIAL_FUNCS]);

// ---------- AST constructors ----------
export const num = (v) => ({ t: 'num', v });
export const id = (n) => ({ t: 'id', n });
export const bin = (op, a, b, imp) => ({ t: 'bin', op, a, b, imp: !!imp });
export const neg = (a) => ({ t: 'neg', a });
export const call = (f, args) => ({ t: 'call', f, args });

// ---------- tokenizer ----------
const SUPDIG = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export function normalizeSource(src) {
  return src
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => '^' + [...m].map((c) => SUPDIG.indexOf(c)).join(''))
    .replace(/[−–—]/g, '-')
    .replace(/[×·⋅∙]/g, '*')
    .replace(/÷/g, '/')
    .replace(/√/g, ' sqrt ')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/∈/g, ' in ')
    .replace(/[“”‘’]/g, '')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')');
}

function tokenize(input) {
  const s = normalizeSource(input);
  const toks = [];
  let i = 0;
  const isAlpha = (c) => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
  const isDigit = (c) => c >= '0' && c <= '9';
  while (i < s.length) {
    const c = s[i];
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\u00a0') { i++; continue; }
    if (isDigit(c) || (c === '.' && isDigit(s[i + 1] || ''))) {
      const m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(s.slice(i));
      toks.push({ k: 'num', v: parseFloat(m[0]), pos: i });
      i += m[0].length;
      continue;
    }
    if (isAlpha(c)) {
      let j = i;
      while (j < s.length && isAlpha(s[j])) j++;
      let name = s.slice(i, j);
      let run = true;
      if (s[j] === '_') {
        let k = j + 1;
        while (k < s.length && (isAlpha(s[k]) || isDigit(s[k]))) k++;
        if (k > j + 1) { name = s.slice(i, k); j = k; run = false; }
      }
      toks.push({ k: 'id', v: name, run, pos: i });
      i = j;
      continue;
    }
    if (GREEK[c]) {
      let name = GREEK[c];
      let j = i + 1;
      if (s[j] === '_') {
        let k = j + 1;
        while (k < s.length && (isAlpha(s[k]) || isDigit(s[k]))) k++;
        if (k > j + 1) { name += s.slice(j, k); j = k; }
      }
      toks.push({ k: 'id', v: name, run: false, pos: i });
      i = j;
      continue;
    }
    const two = s.substr(i, 2);
    if (two === '<=' || two === '>=' || two === '==') { toks.push({ k: 'op', v: two, pos: i }); i += 2; continue; }
    if ('+-*/^()[],;|=<>'.includes(c)) { toks.push({ k: 'op', v: c, pos: i }); i++; continue; }
    if (c === '!' ) throw new ExprError('Factorial is not supported; use gamma(x+1)');
    throw new ExprError(`Unexpected character ‘${c}’`);
  }
  toks.push({ k: 'end', pos: s.length });
  return toks;
}

function splitIdent(s, known) {
  const memo = new Map();
  function rec(i) {
    if (i === s.length) return [];
    if (memo.has(i)) return memo.get(i);
    let best = null;
    for (let j = s.length; j > i; j--) {
      const p = s.slice(i, j);
      if (known.has(p)) {
        const rest = rec(j);
        if (rest) {
          const cand = [p, ...rest];
          if (!best || cand.length < best.length) best = cand;
        }
      }
    }
    memo.set(i, best);
    return best;
  }
  return rec(0);
}

function expandIdents(toks, ctx) {
  const known = new Set([...ctx.names, ...ctx.funcs]);
  const out = [];
  for (const t of toks) {
    if (t.k === 'id' && t.run && !known.has(t.v) && t.v !== 'in') {
      const parts = splitIdent(t.v, known);
      if (parts && parts.length > 1) {
        for (const p of parts) out.push({ k: 'id', v: p, run: false, pos: t.pos });
        continue;
      }
    }
    out.push(t);
  }
  return out;
}

// ---------- parser ----------
class Parser {
  constructor(toks, ctx) { this.t = toks; this.i = 0; this.ctx = ctx; this.abs = 0; }
  get tok() { return this.t[this.i]; }
  isOp(v) { const k = this.tok; return k.k === 'op' && k.v === v; }
  eat(v) { if (this.isOp(v)) { this.i++; return true; } return false; }
  describe() { const k = this.tok; return k.k === 'end' ? 'end of input' : String(k.v); }
  expect(v) { if (!this.eat(v)) throw new ExprError(`Expected ‘${v}’ but found ${this.tok.k === 'end' ? 'end of input' : '‘' + this.describe() + '’'}`); }

  statement() {
    const ast = this.top();
    const clauses = [];
    while (this.eat(';')) {
      if (this.tok.k === 'end') break;
      clauses.push(this.clause());
    }
    if (this.tok.k !== 'end') throw new ExprError(`Unexpected ‘${this.describe()}’`);
    return { ast, clauses };
  }
  clause() {
    const nt = this.tok;
    if (nt.k !== 'id') throw new ExprError('After ‘;’ write a range like  u in [0, 2pi]');
    this.i++;
    if (this.tok.k === 'id' && this.tok.v === 'in') this.i++;
    else if (!this.eat('=')) throw new ExprError('After ‘;’ write a range like  u in [0, 2pi]');
    const r = this.primary();
    if (r.t !== 'list' || r.items.length < 2 || r.items.length > 3) throw new ExprError('A range looks like [min, max]');
    return { name: nt.v, lo: r.items[0], hi: r.items[1] };
  }
  top() {
    const a = this.cmp();
    if (this.eat('=')) { const b = this.cmp(); return { t: 'eq', a, b }; }
    return a;
  }
  cmp() {
    let a = this.add();
    while (this.tok.k === 'op' && ['<', '>', '<=', '>=', '=='].includes(this.tok.v)) {
      const op = this.tok.v; this.i++;
      a = { t: 'cmp', op, a, b: this.add() };
    }
    return a;
  }
  add() {
    let a = this.mul();
    while (this.tok.k === 'op' && (this.tok.v === '+' || this.tok.v === '-')) {
      const op = this.tok.v; this.i++;
      a = bin(op, a, this.mul());
    }
    return a;
  }
  startsFactor(tok) {
    return tok.k === 'num' || tok.k === 'id' || (tok.k === 'op' && tok.v === '(');
  }
  mul() {
    let a = this.unary();
    for (;;) {
      const k = this.tok;
      if (k.k === 'op' && (k.v === '*' || k.v === '/')) {
        this.i++;
        a = bin(k.v, a, this.unary());
      } else if (this.startsFactor(k) && !(k.k === 'id' && k.v === 'in')) {
        a = bin('*', a, this.power(), true);
      } else break;
    }
    return a;
  }
  unary() {
    if (this.eat('-')) return neg(this.unary());
    if (this.eat('+')) return this.unary();
    return this.power();
  }
  power() {
    const base = this.primary();
    if (this.eat('^')) {
      const e = this.unary();
      return bin('^', base, e);
    }
    return base;
  }
  juxtArg() {
    if (this.eat('-')) return neg(this.juxtArg());
    if (this.tok.k === 'num') {
      let a = this.power();
      while (this.startsFactor(this.tok) && !(this.tok.k === 'id' && this.ctx.funcs.has(this.tok.v)) && !(this.tok.k === 'id' && this.tok.v === 'in')) {
        a = bin('*', a, this.power(), true);
      }
      return a;
    }
    return this.power();
  }
  primary() {
    const k = this.tok;
    if (k.k === 'num') { this.i++; return num(k.v); }
    if (k.k === 'id') {
      this.i++;
      const name = k.v;
      if (this.ctx.funcs.has(name)) {
        let pw = null;
        if (this.isOp('^')) {
          this.i++;
          pw = this.eat('-') ? neg(this.primary()) : this.primary();
        }
        let node;
        if (this.eat('(')) {
          const args = [];
          if (!this.isOp(')')) { do { args.push(this.cmp()); } while (this.eat(',')); }
          this.expect(')');
          node = call(name, args);
        } else {
          if (!this.startsFactor(this.tok) && !this.isOp('-')) throw new ExprError(`‘${name}’ needs an argument, e.g. ${name}(x)`);
          node = call(name, [this.juxtArg()]);
        }
        return pw ? bin('^', node, pw) : node;
      }
      return id(name);
    }
    if (k.k === 'op') {
      if (k.v === '(') {
        this.i++;
        const first = this.cmp();
        if (this.isOp(',')) {
          const items = [first];
          while (this.eat(',')) items.push(this.cmp());
          this.expect(')');
          return { t: 'tuple', items };
        }
        this.expect(')');
        return first.t === 'num' || first.t === 'id' ? first : { ...first, paren: true };
      }
      if (k.v === '[') {
        this.i++;
        const items = [];
        if (!this.isOp(']')) { do { items.push(this.cmp()); } while (this.eat(',')); }
        this.expect(']');
        return { t: 'list', items };
      }
      if (k.v === '|') {
        this.i++;
        this.abs++;
        const e = this.cmp();
        this.abs--;
        this.expect('|');
        return call('abs', [e]);
      }
    }
    throw new ExprError(k.k === 'end' ? 'Expression ends unexpectedly' : `Unexpected ‘${this.describe()}’`);
  }
}

export function parse(src, ctx) {
  const toks = expandIdents(tokenize(src), ctx);
  return new Parser(toks, ctx).statement();
}

// ---------- AST utilities ----------
export function freeIds(a, out = new Set()) {
  switch (a.t) {
    case 'id': out.add(a.n); break;
    case 'num': break;
    case 'neg': freeIds(a.a, out); break;
    case 'bin': case 'cmp': case 'eq': freeIds(a.a, out); freeIds(a.b, out); break;
    case 'call': a.args.forEach((x) => freeIds(x, out)); break;
    case 'tuple': case 'list': a.items.forEach((x) => freeIds(x, out)); break;
  }
  return out;
}

function mapAst(a, f) {
  switch (a.t) {
    case 'neg': return { ...a, a: f(a.a) };
    case 'bin': case 'cmp': case 'eq': return { ...a, a: f(a.a), b: f(a.b) };
    case 'call': return { ...a, args: a.args.map(f) };
    case 'tuple': case 'list': return { ...a, items: a.items.map(f) };
    default: return a;
  }
}

function subst(a, map) {
  if (a.t === 'id') return map.has(a.n) ? map.get(a.n) : a;
  return mapAst(a, (x) => subst(x, map));
}

// env: { defs: Map(name->ast), funcs: Map(name->{params, body}) }
export function inline(a, env, stack = []) {
  if (a.t === 'id') {
    const d = env.defs.get(a.n);
    if (d) {
      if (stack.includes(a.n)) throw new ExprError(`Circular definition of ‘${a.n}’`);
      return inline(d, env, [...stack, a.n]);
    }
    return a;
  }
  if (a.t === 'call') {
    const args = a.args.map((x) => inline(x, env, stack));
    const f = env.funcs.get(a.f);
    if (f) {
      const key = a.f + '()';
      if (stack.includes(key)) throw new ExprError(`Circular definition of ‘${a.f}’`);
      if (args.length !== f.params.length) throw new ExprError(`‘${a.f}’ takes ${f.params.length} argument${f.params.length === 1 ? '' : 's'}`);
      const map = new Map(f.params.map((p, i) => [p, { ...args[i], paren: true }]));
      return inline(subst(f.body, map), env, [...stack, key]);
    }
    return { ...a, args };
  }
  return mapAst(a, (x) => inline(x, env, stack));
}

// ---------- code generation ----------
// opts: { args:Set<string>, params:Set<string> }, returns { code, deps:Set }
export function genExpr(ast, opts) {
  const deps = new Set();
  const g = (a) => {
    switch (a.t) {
      case 'num': return Number.isFinite(a.v) ? `(${a.v})` : 'NaN';
      case 'id': {
        if (opts.args.has(a.n)) return 'v_' + a.n;
        if (opts.params.has(a.n)) { deps.add(a.n); return `P[${JSON.stringify(a.n)}]`; }
        if (CONSTS[a.n] !== undefined) return `(${CONSTS[a.n]})`;
        throw new ExprError(`Unknown variable ‘${a.n}’`, { unknown: a.n });
      }
      case 'neg': return `(-${g(a.a)})`;
      case 'bin':
        if (a.op === '^') return `f_pow(${g(a.a)},${g(a.b)})`;
        return `(${g(a.a)}${a.op}${g(a.b)})`;
      case 'cmp': return `((${g(a.a)}${a.op === '==' ? '===' : a.op}${g(a.b)})?1:0)`;
      case 'call': {
        const ar = ARITY[a.f];
        if (!ar) throw new ExprError(`‘${a.f}’ can’t be used inside an expression here`);
        if (a.args.length < ar[0] || a.args.length > ar[1]) {
          throw new ExprError(`‘${a.f}’ takes ${ar[0] === ar[1] ? ar[0] : ar[0] + '–' + ar[1]} argument${ar[1] === 1 ? '' : 's'}`);
        }
        if (a.f === 'if') return `((${g(a.args[0])})!==0?(${g(a.args[1])}):(${g(a.args[2])}))`;
        return `f_${a.f}(${a.args.map(g).join(',')})`;
      }
      case 'tuple': throw new ExprError('A coordinate tuple can’t be used inside an expression');
      case 'list': throw new ExprError('A list can’t be used inside an expression');
      case 'eq': throw new ExprError('Unexpected ‘=’');
    }
    throw new ExprError('Cannot evaluate expression');
  };
  const code = g(ast);
  return { code, deps };
}

const ALIASES = 'const ' + Object.keys(ARITY).filter((n) => n !== 'if').map((n) => `f_${n}=F.${n}`).join(',') + ';';

export function makeFn(code, args, P) {
  // eslint-disable-next-line no-new-func
  return new Function('P', 'F', `"use strict";${ALIASES}return function(${args.map((a) => 'v_' + a).join(',')}){return ${code};}`)(P, F);
}

export function compileAst(ast, args, env, P) {
  const { code, deps } = genExpr(ast, { args: new Set(args), params: env.sliders });
  return { fn: makeFn(code, args, P), code, deps };
}

// ---------- number formatting ----------
export function fmtNum(n, digits = 5) {
  if (typeof n !== 'number') return String(n);
  if (Number.isNaN(n)) return 'NaN';
  if (!Number.isFinite(n)) return n > 0 ? '∞' : '−∞';
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 1e7 || a < 1e-4) return n.toExponential(Math.max(1, digits - 2)).replace(/\.?0+e/, 'e').replace('e+', 'e');
  let s = n.toPrecision(digits);
  if (s.includes('e')) return String(parseFloat(s));
  if (s.includes('.')) s = s.replace(/\.?0+$/, '');
  return s;
}

// ---------- LaTeX ----------
const TEX_FUNCS = {
  sin: '\\sin', cos: '\\cos', tan: '\\tan', asin: '\\arcsin', acos: '\\arccos', atan: '\\arctan', sinh: '\\sinh',
  cosh: '\\cosh', tanh: '\\tanh', ln: '\\ln', log: '\\log', sec: '\\sec', csc: '\\csc', cot: '\\cot', min: '\\min', max: '\\max',
};
const PREC = { add: 1, mul: 2, neg: 3, pow: 4, atom: 5 };

function texName(n) {
  if (n.includes('_')) {
    const [b, ...rest] = n.split('_');
    return `${texName(b)}_{${rest.join('_')}}`;
  }
  if (CONSTS[n] !== undefined && n !== 'e') return `\\${n}`;
  if (GREEK_NAMES.has(n) || ['theta', 'phi', 'rho'].includes(n)) return `\\${n}`;
  if (n.length === 1) return n;
  return `\\mathrm{${n}}`;
}

function texNum(v) {
  if (!Number.isFinite(v)) return '\\infty';
  const s = String(v);
  if (s.includes('e')) {
    const [m, ex] = s.split('e');
    return `${m}\\times10^{${parseInt(ex, 10)}}`;
  }
  return s;
}

function prec(a) {
  switch (a.t) {
    case 'bin': return a.op === '+' || a.op === '-' ? PREC.add : a.op === '^' ? PREC.pow : PREC.mul;
    case 'neg': return PREC.neg;
    case 'cmp': return 0;
    default: return PREC.atom;
  }
}

export function toLatex(a) {
  const wrap = (x, minPrec) => (prec(x) < minPrec ? `\\left(${toLatex(x)}\\right)` : toLatex(x));
  switch (a.t) {
    case 'num': return texNum(a.v);
    case 'id': return texName(a.n);
    case 'neg': return '-' + wrap(a.a, PREC.mul + 1 > PREC.neg ? PREC.neg : PREC.neg);
    case 'bin': {
      if (a.op === '+') return `${toLatex(a.a)}+${toLatex(a.b)}`;
      if (a.op === '-') return `${toLatex(a.a)}-${wrap(a.b, PREC.mul)}`;
      if (a.op === '/') return `\\frac{${stripParen(a.a)}}{${stripParen(a.b)}}`;
      if (a.op === '*') {
        const l = wrap(a.a, PREC.mul), r = wrap(a.b, PREC.mul + 1);
        if (a.imp && !(a.b.t === 'num')) {
          // implicit multiplication: juxtapose
          return `${l}${a.a.t === 'num' || a.b.t === 'call' || a.b.t === 'bin' && a.b.op === '^' ? '\\,' : '\\,'}${r}`;
        }
        return `${l}\\cdot ${r}`;
      }
      if (a.op === '^') {
        if (a.a.t === 'call' && TEX_FUNCS[a.a.f] && a.a.args.length === 1) {
          return `${TEX_FUNCS[a.a.f]}^{${stripParen(a.b)}}\\left(${toLatex(a.a.args[0])}\\right)`;
        }
        const base = prec(a.a) < PREC.atom || (a.a.t === 'call' && a.a.f !== 'sqrt' && a.a.f !== 'abs') ? `\\left(${toLatex(a.a)}\\right)` : toLatex(a.a);
        return `{${base}}^{${stripParen(a.b)}}`;
      }
      return '';
    }
    case 'cmp': return `${toLatex(a.a)}${{ '<': '<', '>': '>', '<=': '\\le ', '>=': '\\ge ', '==': '=' }[a.op]}${toLatex(a.b)}`;
    case 'eq': return `${toLatex(a.a)}=${toLatex(a.b)}`;
    case 'tuple': return `\\left(${a.items.map(toLatex).join(',\\,')}\\right)`;
    case 'list': return `\\left[${a.items.map(toLatex).join(',\\,')}\\right]`;
    case 'call': {
      const args = a.args.map(toLatex);
      switch (a.f) {
        case 'sqrt': return `\\sqrt{${args[0]}}`;
        case 'cbrt': return `\\sqrt[3]{${args[0]}}`;
        case 'abs': return `\\left|${args[0]}\\right|`;
        case 'exp': return `e^{${args[0]}}`;
        case 'sq': return `{\\left(${args[0]}\\right)}^{2}`;
        case 'floor': return `\\left\\lfloor ${args[0]}\\right\\rfloor`;
        case 'ceil': return `\\left\\lceil ${args[0]}\\right\\rceil`;
        case 'pow': return `{\\left(${args[0]}\\right)}^{${args[1]}}`;
        case 'field': return `\\vec{F}\\left(${args.join(',\\,')}\\right)`;
        default:
          return `${TEX_FUNCS[a.f] || `\\operatorname{${a.f.replace(/_/g, '\\_')}}`}\\left(${args.join(',\\,')}\\right)`;
      }
    }
  }
  return '';
}

function stripParen(a) { return toLatex(a); }

export function greekToAscii(s) {
  return s.replace(/[α-ωΑ-Ω]/g, (c) => GREEK[c] || c);
}

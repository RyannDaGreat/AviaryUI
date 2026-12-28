// Compile an AST to a JS closure (frame) => value.
// A "frame" is an array of local slots: graph variables and bound variables live there.

import { CONSTS } from './names.js';
import {
  P, EvalError, isArr, bc, map1, addS, subS, mulS, divS, powS, negS, powN, cmpS, andV, truthy, factorial,
} from './values.js';
import { makeBuiltin, isBuiltin } from './builtins.js';
import { derivative, integrate } from './numeric.js';

export class Registry {
  constructor() { this.cells = new Map(); this.fns = new Map(); }
  cell(name) {
    let c = this.cells.get(name);
    if (!c) { c = { name, value: NaN, ver: 1, defined: false, owner: null }; this.cells.set(name, c); }
    return c;
  }
  fn(name) {
    let f = this.fns.get(name);
    if (!f) { f = { name, params: [], body: null, nslots: 0, ver: 1, defined: false, owner: null }; this.fns.set(name, f); }
    return f;
  }
}

export function newCtx(reg, scope, base) {
  return { reg, scope: new Map(scope), nslots: { n: base ?? scope.size }, uses: new Set(), undef: new Set(), undefFns: new Set() };
}

function child(ctx, bindings) {
  const scope = new Map(ctx.scope);
  for (const [k, v] of bindings) scope.set(k, v);
  return { ...ctx, scope };
}

function callUser(fn, args) {
  if (!fn.body) throw new EvalError(`Function '${fn.name}' is not defined`);
  let n = -1;
  for (const a of args) {
    if (!isArr(a)) continue;
    if (n >= 0 && a.length !== n) throw new EvalError(`List lengths differ (${n} vs ${a.length})`);
    n = a.length;
  }
  if (n >= 0) {
    const out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = callUser(fn, args.map((a) => (isArr(a) ? a[i] : a)));
    return out;
  }
  const fr = new Array(fn.nslots);
  for (let i = 0; i < fn.params.length; i++) fr[i] = args[i] === undefined ? NaN : args[i];
  return fn.body(fr);
}

const num = (v) => {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  throw new EvalError('Expected a number');
};

function degS(v) { return map1((x) => num(x) * Math.PI / 180, v); }

export function compile(n, ctx) {
  switch (n.t) {
    case 'num': { const v = n.v; return () => v; }
    case 'paren': return compile(n.a, ctx);
    case 'var': {
      const name = n.name;
      if (ctx.scope.has(name)) { const s = ctx.scope.get(name); return (fr) => fr[s]; }
      if (name in CONSTS) { const v = CONSTS[name]; return () => v; }
      ctx.uses.add(name);
      const cell = ctx.reg.cell(name);
      if (!cell.defined) ctx.undef.add(name);
      return () => cell.value;
    }
    case 'neg': {
      const a = compile(n.a, ctx);
      return (fr) => { const v = a(fr); return typeof v === 'number' ? -v : map1(negS, v); };
    }
    case 'bin': return compileBin(n, ctx);
    case 'fact': { const a = compile(n.a, ctx); return (fr) => map1((x) => factorial(num(x)), a(fr)); }
    case 'deg': { const a = compile(n.a, ctx); return (fr) => degS(a(fr)); }
    case 'dot': {
      const a = compile(n.a, ctx);
      const k = n.k;
      return (fr) => map1((p) => { if (!(p instanceof P)) throw new EvalError(`.${k} needs a point`); return p[k]; }, a(fr));
    }
    case 'tuple': {
      if (n.items.length !== 2) throw new EvalError('Only 2D points (a, b) are supported');
      const ax = compile(n.items[0], ctx), ay = compile(n.items[1], ctx);
      return (fr) => {
        const x = ax(fr), y = ay(fr);
        if (typeof x === 'number' && typeof y === 'number') return new P(x, y);
        return bc((a, b) => new P(num(a), num(b)), x, y);
      };
    }
    case 'list': {
      const items = n.items.map((it) => compile(it, ctx));
      return (fr) => {
        const out = [];
        for (const f of items) { const v = f(fr); if (isArr(v)) out.push(...v); else out.push(v); }
        return out;
      };
    }
    case 'range': {
      const s = compile(n.start, ctx), e = compile(n.end, ctx), nx = n.next ? compile(n.next, ctx) : null;
      return (fr) => {
        const a = num(s(fr)), b = num(e(fr));
        const step = nx ? num(nx(fr)) - a : 1;
        if (!Number.isFinite(a) || !Number.isFinite(b) || !step) return [];
        const count = Math.floor((b - a) / step + 1e-9) + 1;
        if (count > 200000) throw new EvalError('List too long (limit 200000)');
        if (count <= 0) return [];
        const out = new Array(count);
        for (let i = 0; i < count; i++) out[i] = a + i * step;
        return out;
      };
    }
    case 'index': {
      const a = compile(n.a, ctx), ix = compile(n.i, ctx);
      return (fr) => {
        const L = a(fr), i = ix(fr);
        if (!isArr(L)) throw new EvalError('Only lists can be indexed with [ ]');
        const pick = (k) => { k = Math.floor(num(k)); return k >= 1 && k <= L.length ? L[k - 1] : NaN; };
        if (isArr(i)) {
          if (i.length && typeof i[0] === 'boolean') return L.filter((_, j) => i[j]);
          return i.map(pick);
        }
        return pick(i);
      };
    }
    case 'rel': return compileRel(n, ctx);
    case 'pw': return compilePw(n, ctx);
    case 'deriv': return compileDeriv(n.body, n.v, 1, ctx);
    case 'call': return compileCall(n, ctx);
    case 'tilde': throw new EvalError('Regression (~) is only allowed at the top level');
    default: throw new EvalError(`Cannot evaluate '${n.t}'`);
  }
}

function compileBin(n, ctx) {
  const a = compile(n.a, ctx), b = compile(n.b, ctx);
  switch (n.op) {
    case '+': return (fr) => { const x = a(fr), y = b(fr); return typeof x === 'number' && typeof y === 'number' ? x + y : bc(addS, x, y); };
    case '-': return (fr) => { const x = a(fr), y = b(fr); return typeof x === 'number' && typeof y === 'number' ? x - y : bc(subS, x, y); };
    case '*': return (fr) => { const x = a(fr), y = b(fr); return typeof x === 'number' && typeof y === 'number' ? x * y : bc(mulS, x, y); };
    case '/': return (fr) => { const x = a(fr), y = b(fr); return typeof x === 'number' && typeof y === 'number' ? x / y : bc(divS, x, y); };
    case '^': return (fr) => { const x = a(fr), y = b(fr); return typeof x === 'number' && typeof y === 'number' ? powN(x, y) : bc(powS, x, y); };
    default: throw new EvalError(`Unknown operator ${n.op}`);
  }
}

function compileRel(n, ctx) {
  const args = n.args.map((a) => compile(a, ctx));
  const ops = n.ops;
  if (ops.length === 1) {
    const op = ops[0], a = args[0], b = args[1];
    return (fr) => {
      const x = a(fr), y = b(fr);
      if (typeof x === 'number' && typeof y === 'number') {
        switch (op) {
          case '<': return x < y;
          case '>': return x > y;
          default: return cmpS(op, x, y);
        }
      }
      return bc((p, q) => cmpS(op, p, q), x, y);
    };
  }
  return (fr) => {
    const vals = args.map((f) => f(fr));
    let res = true;
    for (let i = 0; i < ops.length; i++) {
      const r = bc((p, q) => cmpS(ops[i], p, q), vals[i], vals[i + 1]);
      res = andV(res, r);
    }
    return res;
  };
}

function compilePw(n, ctx) {
  const brs = n.branches.map((b) => ({ c: compile(b.c, ctx), v: compile(b.v, ctx) }));
  const other = n.other ? compile(n.other, ctx) : null;
  return (fr) => {
    for (let k = 0; k < brs.length; k++) {
      const c = brs[k].c(fr);
      if (c === true) return brs[k].v(fr);
      if (isArr(c)) return pwList(fr, brs, other, k, c);
    }
    return other ? other(fr) : NaN;
  };
}
function pwList(fr, brs, other, k0, firstCond) {
  const conds = [];
  const vals = [];
  let len = firstCond.length;
  for (let k = k0; k < brs.length; k++) {
    const c = k === k0 ? firstCond : brs[k].c(fr);
    conds.push(c);
    vals.push(brs[k].v(fr));
    if (isArr(c)) len = Math.max(len, c.length);
  }
  const ov = other ? other(fr) : NaN;
  const out = new Array(len);
  for (let i = 0; i < len; i++) {
    let res = isArr(ov) ? ov[i] : ov;
    for (let k = 0; k < conds.length; k++) {
      const c = isArr(conds[k]) ? conds[k][i] : conds[k];
      if (c === true) { res = isArr(vals[k]) ? vals[k][i] : vals[k]; break; }
    }
    out[i] = res;
  }
  return out;
}

function compileDeriv(body, v, order, ctx) {
  if (!ctx.scope.has(v)) {
    // not a graph/bound variable here: allocate a slot that stays NaN unless it's a defined cell
    const cell = ctx.reg.cell(v);
    ctx.uses.add(v);
    const slot = ctx.nslots.n++;
    const c2 = child(ctx, [[v, slot]]);
    const g = compile(body, c2);
    return (fr) => {
      const x0 = cell.value;
      if (typeof x0 !== 'number') return NaN;
      return derivative((u) => { fr[slot] = u; return num(g(fr)); }, x0, order);
    };
  }
  const slot = ctx.scope.get(v);
  const g = compile(body, ctx);
  return (fr) => {
    const x0 = fr[slot];
    if (isArr(x0)) throw new EvalError('Derivative needs a single value');
    try {
      return derivative((u) => { fr[slot] = u; return num(g(fr)); }, x0, order);
    } finally { fr[slot] = x0; }
  };
}

function compileCall(n, ctx) {
  const { name } = n;
  const a = n.args;
  let f;
  if (n.user || (!isBuiltin(name) && name !== 'int' && name !== 'deriv' && name !== 'sum' && name !== 'prod')) {
    f = compileUserCall(n, ctx);
  } else if ((name === 'sum' || name === 'prod') && a.length === 4) {
    f = compileSeries(n, ctx);
  } else if (name === 'int') {
    f = compileInt(n, ctx);
  } else if (name === 'deriv') {
    if (a.length < 2 || a[1].t !== 'var') throw new EvalError('deriv(expr, x) needs a variable name as its second argument');
    f = compileDeriv(a[0], a[1].name, a[2] ? 1 : 1, ctx);
  } else {
    f = makeBuiltin(name, a.map((x) => compile(x, ctx)));
  }
  if (n.pow) {
    const p = compile(n.pow, ctx);
    return (fr) => bc(powS, f(fr), p(fr));
  }
  return f;
}

function compileUserCall(n, ctx) {
  const fn = ctx.reg.fn(n.name);
  ctx.uses.add(n.name);
  if (!fn.defined) ctx.undefFns.add(n.name);
  const args = n.args.map((x) => compile(x, ctx));
  if (n.primes > 0) {
    const order = n.primes;
    return (fr) => {
      const x0 = args[0](fr);
      return map1((x) => derivative((u) => num(callUser(fn, [u])), num(x), order), x0);
    };
  }
  if (args.length === 1) {
    const a0 = args[0];
    return (fr) => callUser(fn, [a0(fr)]);
  }
  return (fr) => callUser(fn, args.map((f) => f(fr)));
}

function compileSeries(n, ctx) {
  const a = n.args;
  if (a[0].t !== 'var') throw new EvalError(`${n.name}(k, from, to, expr): first argument must be a variable name`);
  const slot = ctx.nslots.n++;
  const lo = compile(a[1], ctx), hi = compile(a[2], ctx);
  const body = compile(a[3], child(ctx, [[a[0].name, slot]]));
  const isSum = n.name === 'sum';
  return (fr) => {
    const l = Math.ceil(num(lo(fr)) - 1e-9), h = Math.floor(num(hi(fr)) + 1e-9);
    if (!Number.isFinite(l) || !Number.isFinite(h)) return NaN;
    if (h - l > 1e6) throw new EvalError('Series too long');
    const saved = fr[slot];
    let acc = isSum ? 0 : 1;
    for (let k = l; k <= h; k++) {
      fr[slot] = k;
      const v = body(fr);
      acc = isSum ? bc(addS, acc, v) : bc(mulS, acc, v);
    }
    fr[slot] = saved;
    return acc;
  };
}

function compileInt(n, ctx) {
  const a = n.args;
  if (a.length < 3) throw new EvalError('int(a, b, expr) needs lower bound, upper bound and an expression');
  const vname = a[3] && a[3].t === 'var' ? a[3].name : 'x';
  const slot = ctx.nslots.n++;
  const lo = compile(a[0], ctx), hi = compile(a[1], ctx);
  const body = compile(a[2], child(ctx, [[vname, slot]]));
  return (fr) => {
    const l = num(lo(fr)), h = num(hi(fr));
    const saved = fr[slot];
    try {
      return integrate((u) => { fr[slot] = u; return num(body(fr)); }, l, h);
    } finally { fr[slot] = saved; }
  };
}

/** Compile a restriction/condition list into one predicate (frame) => boolean. */
export function compileConds(conds, ctx) {
  const fs = conds.map((c) => compile(c, ctx));
  if (!fs.length) return null;
  if (fs.length === 1) { const f = fs[0]; return (fr) => truthy(f(fr)); }
  return (fr) => { for (const f of fs) if (!truthy(f(fr))) return false; return true; };
}

export { callUser };

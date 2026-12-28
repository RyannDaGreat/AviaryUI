// The engine turns a list of items (document model) into evaluated nodes with plot descriptors.
// It is plain JS (no Svelte) so it can also render demo thumbnails offscreen.

import { parse, emptyKnown, scanDefinition, freeNames, parseExpression } from '../math/parser.js';
import { compile, newCtx, Registry, compileConds, callUser } from '../math/compile.js';
import { toHTML, nameToHTML, esc } from '../math/pretty.js';
import { fitRegression } from '../math/regress.js';
import { P, EvalError, isArr } from '../math/values.js';
import { CONSTS } from '../math/names.js';
import { fmtValue, fmtNum, numText, niceStep } from './format.js';

export const NFR = 5; // reserved frame slots: x, y, t, theta, r
const NAME_RE = /^[A-Za-z]+(?:_(?:\{[^}]+\}|[A-Za-z0-9]+))?$/;

export function normName(s) {
  s = (s || '').trim();
  if (!NAME_RE.test(s)) return null;
  const n = s.replace(/_\{([^}]+)\}/, '_$1');
  if (n === 'x' || n === 'y' || n in CONSTS) return null;
  return n;
}

function sameValue(a, b) {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return Number.isNaN(a) && Number.isNaN(b);
  if (isArr(a) && isArr(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!sameValue(a[i], b[i])) return false;
    return true;
  }
  if (a instanceof P && b instanceof P) return a.x === b.x && a.y === b.y;
  return false;
}

function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + s.length.toString(36);
}

const strip = (n) => { while (n && n.t === 'paren') n = n.a; return n; };

function declOf(stmt) {
  if (stmt.restrict.length) return null;
  const b = stmt.body;
  if (b.t === 'rel' && b.ops.length === 1 && b.ops[0] === '=') {
    const l = b.args[0], r = b.args[1];
    if (l.t === 'var' && l.name !== 'x' && l.name !== 'y' && !(l.name in CONSTS)) {
      if (l.name === 'r') return null; // r = ... is always a polar curve
      return { kind: 'var', name: l.name, rhs: r };
    }
    if (l.t === 'call' && l.user && !l.pow && !l.primes && l.args.every((a) => a.t === 'var')) {
      const names = l.args.map((a) => a.name);
      if (new Set(names).size === names.length) return { kind: 'fn', name: l.name, params: names, rhs: r };
    }
  }
  return null;
}

export class Engine {
  constructor() {
    this.reg = new Registry();
    this.nodes = [];
    this.byId = new Map();
    this.order = [];
    this.parseMemo = new Map();
    this.known = emptyKnown();
    this.kSig = '';
    this.version = 0;
  }

  // ---------- helpers ----------
  parseCached(text) {
    const key = this.kSig + '\u0000' + text;
    let r = this.parseMemo.get(key);
    if (!r) {
      try {
        const stmt = parse(text, this.known);
        // run the recursive passes once here so a pathological expression becomes a normal error
        freeNames(stmt.body); toHTML(stmt); declOf(stmt);
        r = { ok: true, stmt };
      } catch (e) {
        const msg = e instanceof RangeError ? 'This expression is too long or too deeply nested' : e.message;
        r = { ok: false, error: { message: msg, pos: e.pos } };
      }
      if (this.parseMemo.size > 4000) this.parseMemo.clear();
      this.parseMemo.set(key, r);
    }
    return r;
  }

  evalConst(text) {
    try {
      const { body, restrict } = parse(String(text), this.known);
      if (restrict.length || body.t === 'rel' || body.t === 'tilde') return NaN;
      const ctx = newCtx(this.reg, new Map(), 0);
      const f = compile(body, ctx);
      const v = f(new Array(ctx.nslots.n));
      return typeof v === 'number' ? v : NaN;
    } catch (e) { return NaN; }
  }

  graphScope(declared) {
    const m = new Map([['x', 0], ['y', 1]]);
    if (!declared.has('t')) m.set('t', 2);
    if (!declared.has('theta')) m.set('theta', 3);
    if (!declared.has('r')) m.set('r', 4);
    return m;
  }

  // ---------- structural update ----------
  update(items) {
    const known = emptyKnown();
    for (const it of items) {
      if (it.type === 'table') {
        for (const c of it.cols || []) { const nm = normName(c.name); if (nm) known.names.add(nm); }
      } else if (it.type !== 'note') {
        const d = scanDefinition(it.text || '');
        if (d) (d.fn ? known.funcs : known.names).add(d.name);
      }
    }
    this.known = known;
    this.kSig = [...known.names].sort().join(',') + '|' + [...known.funcs].sort().join(',');

    // Phase A: parse + declarations
    const pas = items.map((item) => {
      const pa = { item, id: item.id, type: item.type || 'expr', parsed: null, decl: null, dup: null, regParams: [], cols: null };
      if (pa.type === 'expr') {
        const text = (item.text || '').trim();
        pa.parsed = text ? this.parseCached(item.text) : { ok: false, empty: true };
      }
      return pa;
    });
    const byPa = new Map(pas.map((p) => [p.id, p]));
    const declared = new Map();
    const declare = (pa, name, kind) => {
      if (declared.has(name)) return false;
      declared.set(name, { id: pa.id, kind });
      return true;
    };
    for (const pa of pas) {
      if (pa.type === 'expr' && pa.parsed.ok) {
        const d = declOf(pa.parsed.stmt);
        if (d) {
          if (declare(pa, d.name, d.kind)) pa.decl = d;
          else pa.dup = `'${d.name}' is already defined on another line`;
        }
      } else if (pa.type === 'table') {
        pa.cols = (pa.item.cols || []).map((c) => {
          const name = normName(c.name);
          const col = { name, raw: c.name, ok: false, err: null };
          if (!name) col.err = 'Column header must be a name like x_1';
          else if (!declare(pa, name, 'table')) col.err = `'${name}' is already defined on another line`;
          else col.ok = true;
          return col;
        });
      }
    }
    for (const pa of pas) {
      if (pa.type === 'expr' && pa.parsed.ok && !pa.decl && pa.parsed.stmt.body.t === 'tilde') {
        const fv = freeNames(pa.parsed.stmt.body.b).vars;
        for (const n of fv) {
          if (declared.has(n) || n === 'x' || n === 'y' || n in CONSTS || /^[xy]_/.test(n)) continue;
          if (declare(pa, n, 'reg')) pa.regParams.push(n);
        }
      }
    }
    // Registry bookkeeping
    for (const c of this.reg.cells.values()) { c.defined = false; c.owner = null; }
    for (const f of this.reg.fns.values()) { f.defined = false; f.owner = null; }
    for (const [name, d] of declared) {
      if (d.kind === 'fn') { const f = this.reg.fn(name); f.defined = true; f.owner = d.id; }
      else { const c = this.reg.cell(name); c.defined = true; c.owner = d.id; }
    }
    for (const c of this.reg.cells.values()) {
      if (!c.defined && !(typeof c.value === 'number' && Number.isNaN(c.value))) { c.value = NaN; c.ver++; }
    }
    for (const f of this.reg.fns.values()) {
      if (!f.defined && f.body) { f.body = null; f.ver++; }
    }

    // Signatures
    const memo = new Map();
    const usesOf = (pa) => {
      const out = new Set();
      if (pa.type === 'expr' && pa.parsed.ok) {
        const st = pa.parsed.stmt;
        const a = freeNames(st.body);
        a.vars.forEach((v) => out.add(v)); a.fns.forEach((v) => out.add(v));
        for (const r of st.restrict) { const b = freeNames(r); b.vars.forEach((v) => out.add(v)); b.fns.forEach((v) => out.add(v)); }
        for (const p of pa.regParams) out.delete(p);
        if (pa.decl) out.delete(pa.decl.name);
      } else if (pa.type === 'table') {
        for (const c of pa.item.cols || []) {
          for (const cell of c.cells || []) {
            if (!String(cell).trim()) continue;
            const r = this.parseCached(String(cell));
            if (r.ok) { const a = freeNames(r.stmt.body); a.vars.forEach((v) => out.add(v)); a.fns.forEach((v) => out.add(v)); }
          }
        }
        for (const c of pa.cols) if (c.name) out.delete(c.name);
      }
      if (pa.type === 'expr' && pa.item.domain) {
        for (const k of ['min', 'max']) {
          const r = this.parseCached(String(pa.item.domain[k] ?? ''));
          if (r.ok) { const a = freeNames(r.stmt.body); a.vars.forEach((v) => out.add(v)); }
        }
      }
      return out;
    };
    const sigOf = (pa, stack) => {
      if (memo.has(pa.id)) return memo.get(pa.id);
      if (stack.has(pa.id)) return 'cyc';
      stack.add(pa.id);
      const it = pa.item;
      const { anim, ...slCfg } = it.slider || {};
      void anim;
      let s = JSON.stringify([pa.type, it.text, slCfg, it.domain, it.cols, this.kSig]);
      for (const name of [...usesOf(pa)].sort()) {
        const d = declared.get(name);
        s += '|' + name + '=' + (d ? (d.id === pa.id ? 'self' : sigOf(byPa.get(d.id), stack)) : 'U');
      }
      stack.delete(pa.id);
      const h = hash(s);
      memo.set(pa.id, h);
      return h;
    };

    const prevById = this.byId;
    const nodes = [];
    const byId = new Map();
    for (const pa of pas) {
      const sig = sigOf(pa, new Set());
      let node = prevById.get(pa.id);
      if (node && node.sig === sig && node.type === pa.type) {
        node.item = pa.item;
      } else {
        node = this.buildNode(pa, declared, sig);
      }
      nodes.push(node);
      byId.set(pa.id, node);
    }
    this.nodes = nodes;
    this.byId = byId;

    // Dependency order
    const producer = new Map();
    for (const node of nodes) for (const n of node.declNames || []) if (!producer.has(n)) producer.set(n, node);
    const order = [];
    const state = new Map();
    const stack = [];
    const visit = (node) => {
      const st = state.get(node);
      if (st === 2) return;
      if (st === 1) {
        // found a cycle: everything on the stack from this node onwards is part of it
        const k = stack.indexOf(node);
        for (let i = k; i < stack.length; i++) stack[i].cyc = true;
        return;
      }
      state.set(node, 1);
      stack.push(node);
      for (const u of node.depNames || []) {
        const p = producer.get(u);
        if (p) visit(p);
      }
      stack.pop();
      state.set(node, 2);
      order.push(node);
    };
    for (const node of nodes) { node.cyc = false; node.depCyc = false; }
    for (const node of nodes) visit(node);
    for (const node of order) {
      if (node.cyc) continue;
      for (const u of node.depNames || []) {
        const p = producer.get(u);
        if (p && (p.cyc || p.depCyc)) { node.depCyc = true; break; }
      }
    }
    this.order = order;
    for (const node of nodes) {
      if (node.cyc && node.kind !== 'error') node.runError = 'Circular definition: this depends on itself';
      else if (node.depCyc && node.kind !== 'error') node.runError = 'Depends on a circular definition';
      else if (/circular definition/i.test(node.runError || '')) node.runError = null;
    }
    this.tick();
    this.version++;
  }

  newNode(pa, sig) {
    return {
      id: pa.id, type: pa.type, sig, item: pa.item, kind: 'empty', error: null, runError: null, html: '',
      plots: [], exec: null, dirty: true, lastSig: null, depNames: [], declNames: [], declCells: [], declFns: [],
      undef: [], undefFns: [], value: undefined, valueText: '', slider: null, reg: null, domain: null, cols: null,
      cyc: false, cache: null,
    };
  }

  buildNode(pa, declared, sig) {
    const node = this.newNode(pa, sig);
    node.declNames = [];
    if (pa.type === 'note') { node.kind = 'note'; return node; }
    try {
      if (pa.type === 'table') this.buildTable(node, pa);
      else this.buildExpr(node, pa, declared);
    } catch (e) {
      node.kind = 'error';
      node.error = e instanceof RangeError ? 'This expression is too long or too deeply nested' : (e && e.message ? e.message : String(e));
      node.plots = []; node.exec = null;
      if (pa.decl) {
        const c = pa.decl.kind === 'fn' ? null : this.reg.cell(pa.decl.name);
        if (c) { c.value = NaN; c.ver++; }
        else { const f = this.reg.fn(pa.decl.name); f.body = null; f.ver++; }
      }
    }
    return node;
  }

  finishCtxs(node, ctxs, exclude = []) {
    const uses = new Set(), undef = new Set(), undefFns = new Set();
    for (const c of ctxs) {
      c.uses.forEach((u) => uses.add(u));
      c.undef.forEach((u) => undef.add(u));
      c.undefFns.forEach((u) => undefFns.add(u));
    }
    for (const e of exclude) { uses.delete(e); undef.delete(e); }
    node.depNames = [...uses];
    node.undef = [...undef];
    node.undefFns = [...undefFns];
  }

  buildExpr(node, pa, declared) {
    const item = pa.item;
    if (pa.parsed.empty) { node.kind = 'empty'; return; }
    if (!pa.parsed.ok) {
      node.kind = 'error';
      node.error = pa.parsed.error.message;
      node.errorPos = pa.parsed.error.pos;
      return;
    }
    const stmt = pa.parsed.stmt;
    node.html = toHTML(stmt);
    if (pa.dup) throw new EvalError(pa.dup);
    const body = stmt.body;
    const reg = this.reg;
    const ctxs = [];
    const mk = (scope, base = NFR) => { const c = newCtx(reg, scope, base); ctxs.push(c); return c; };
    const gscope = this.graphScope(declared);
    const fvAll = freeNames(body);
    for (const r of stmt.restrict) { const f = freeNames(r); f.vars.forEach((v) => fvAll.vars.add(v)); f.fns.forEach((v) => fvAll.fns.add(v)); }
    const gfree = [...fvAll.vars].filter((n) => gscope.has(n));
    const has = (n, name) => freeNames(n).vars.has(name) && gscope.has(name);
    const restrictOf = (ctx) => (stmt.restrict.length ? compileConds(stmt.restrict, ctx) : null);

    // ----- declarations -----
    if (pa.decl && pa.decl.kind === 'fn') {
      const d = pa.decl;
      const fn = reg.fn(d.name);
      const ctx = mk(new Map(d.params.map((p, i) => [p, i])), d.params.length);
      const f = compile(d.rhs, ctx);
      fn.params = d.params; fn.body = f; fn.nslots = ctx.nslots.n;
      node.kind = 'fn';
      node.declNames = [d.name]; node.declFns = [fn];
      node.exec = () => true;
      if (d.params.length === 1) {
        const ctx2 = mk(new Map([[d.params[0], 0]]), NFR);
        const f2 = compile(d.rhs, ctx2);
        node.plots = [{ type: 'fx', fn: f2, nslots: ctx2.nslots.n, restrict: null }];
      }
      this.finishCtxs(node, ctxs);
      return;
    }
    if (pa.decl && pa.decl.kind === 'var') {
      const d = pa.decl;
      const cell = reg.cell(d.name);
      const ctx = mk(new Map(), 0);
      const f = compile(d.rhs, ctx);
      const n = ctx.nslots.n;
      node.declNames = [d.name]; node.declCells = [cell];
      const rv = freeNames(d.rhs);
      let sliderVal = null;
      if (rv.vars.size === 0 && rv.fns.size === 0) {
        const v = f(new Array(n));
        if (typeof v === 'number' && Number.isFinite(v)) sliderVal = v;
      }
      if (sliderVal !== null) {
        node.kind = 'slider';
        node.sliderValue = sliderVal;
        node.sliderParsed = sliderVal;
        const s = item.slider || {};
        let min = this.evalConst(s.min ?? ''), max = this.evalConst(s.max ?? '');
        if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) {
          const m = Math.abs(sliderVal) <= 10 ? 10 : Math.pow(10, Math.ceil(Math.log10(Math.abs(sliderVal) + 1e-9)));
          if (!Number.isFinite(min) || min >= (Number.isFinite(max) ? max : m)) min = -m;
          if (!Number.isFinite(max) || max <= min) max = m;
          if (sliderVal < min) min = sliderVal; if (sliderVal > max) max = sliderVal;
        }
        let step = this.evalConst(s.step ?? '');
        if (!(step > 0)) step = niceStep((max - min) / 200);
        node.slider = { name: d.name, min, max, step };
        node.exec = () => {
          const ch = !sameValue(cell.value, node.sliderValue);
          cell.value = node.sliderValue; node.value = cell.value;
          return ch;
        };
        this.finishCtxs(node, ctxs);
        return;
      }
      node.kind = 'def';
      node.exec = () => {
        let v;
        try { v = f(new Array(n).fill(NaN)); node.runError = null; } catch (e) { v = NaN; node.runError = e.message; }
        const ch = !sameValue(cell.value, v);
        cell.value = v; node.value = v; node.valueText = fmtValue(v);
        return ch;
      };
      const rhs = strip(d.rhs);
      node.plots = [{ type: 'value', get: () => cell.value, drag: rhs.t === 'tuple' ? this.dragInfo(rhs, item.text) : null, src: item.text, itemId: item.id }];
      this.finishCtxs(node, ctxs);
      return;
    }

    // ----- regression -----
    if (body.t === 'tilde') { this.buildRegression(node, pa, stmt, mk, ctxs); return; }

    // ----- relations -----
    if (body.t === 'rel') {
      const isEq = body.ops.length === 1 && body.ops[0] === '=';
      if (isEq) {
        let L = body.args[0], R = body.args[1];
        const uL = strip(L), uR = strip(R);
        const isV = (n, name) => n.t === 'var' && n.name === name;
        if (uL.t === 'var' && uL.name in CONSTS) throw new EvalError(`'${uL.name}' is a built-in constant and cannot be redefined`);
        if (isV(uR, 'y') && !has(L, 'y')) { [L, R] = [R, L]; }
        else if (isV(uR, 'x') && !has(L, 'x') && !isV(uL, 'y')) { [L, R] = [R, L]; }
        const uL2 = strip(L);
        if (isV(uL2, 'y') && !has(R, 'y') && gscope.has('y')) {
          const ctx = mk(gscope);
          const fn = compile(R, ctx);
          const restrict = restrictOf(ctx);
          node.kind = 'curve';
          node.plots = [{ type: 'fx', fn, nslots: ctx.nslots.n, restrict }];
        } else if (isV(uL2, 'x') && !has(R, 'x')) {
          const ctx = mk(gscope);
          const fn = compile(R, ctx);
          const restrict = restrictOf(ctx);
          node.kind = 'curve';
          node.plots = [{ type: 'fy', fn, nslots: ctx.nslots.n, restrict }];
        } else if (isV(uL2, 'r') && gscope.has('r') && !has(R, 'r')) {
          const ctx = mk(gscope);
          const fn = compile(R, ctx);
          const restrict = restrictOf(ctx);
          node.kind = 'polar';
          node.plots = [{ type: 'polar', fn, slot: 3, nslots: ctx.nslots.n, restrict, ...this.domainFns(node, item, mk, '0', '6pi') }];
        } else {
          if (!gfree.length) throw new EvalError('Nothing to graph here: use x and/or y');
          const ctx = mk(gscope);
          const fn = compile({ t: 'bin', op: '-', a: L, b: R }, ctx);
          const restrict = restrictOf(ctx);
          const polar = gfree.includes('r') || gfree.includes('theta');
          node.kind = 'implicit';
          node.plots = [{ type: 'implicit', fn, nslots: ctx.nslots.n, restrict, polar }];
        }
      } else {
        if (!gfree.length) throw new EvalError('Nothing to shade: use x and/or y');
        const ctx = mk(gscope);
        const restrict = restrictOf(ctx);
        const polar = gfree.includes('r') || gfree.includes('theta');
        const pairs = body.ops.map((op, i) => ({ t: 'rel', ops: [op], args: [body.args[i], body.args[i + 1]] }));
        const pred0 = compile(body, ctx);
        const pred = restrict ? (fr) => { const v = pred0(fr); return (v === true || (isArr(v) && v.every(Boolean))) && restrict(fr); } : pred0;
        const boundaries = body.ops.map((op, i) => {
          const bctx = mk(gscope);
          const F = compile({ t: 'bin', op: '-', a: body.args[i], b: body.args[i + 1] }, bctx);
          const others = pairs.filter((_, j) => j !== i);
          const filt = compileConds([...others, ...stmt.restrict], bctx);
          return { type: 'implicit', fn: F, nslots: bctx.nslots.n, restrict: filt, polar, dashed: op === '<' || op === '>' };
        });
        node.kind = 'region';
        node.plots = [{ type: 'region', pred, nslots: ctx.nslots.n, polar, boundaries }];
      }
      this.finishCtxs(node, ctxs);
      return;
    }

    // ----- value expressions -----
    const tup = strip(body);
    if (tup.t === 'tuple') {
      const cand = ['t', 'theta', 'x'].find((n) => gfree.includes(n));
      const others = gfree.filter((n) => n !== cand);
      if (others.length) throw new EvalError(`Unexpected variable '${others[0]}' in a point`);
      if (cand) {
        const ctx = mk(gscope);
        const fn = compile(tup, ctx);
        const restrict = restrictOf(ctx);
        node.kind = 'param';
        node.plots = [{ type: 'param', fn, slot: gscope.get(cand), nslots: ctx.nslots.n, restrict, ...this.domainFns(node, item, mk, '0', '2pi') }];
        node.domain.varName = cand;
        this.finishCtxs(node, ctxs);
        return;
      }
    }
    if (gfree.length) {
      const only = gfree.length === 1 ? gfree[0] : null;
      if (only === 'x' || only === 'y') {
        const ctx = mk(gscope);
        const fn = compile(body, ctx);
        const restrict = restrictOf(ctx);
        node.kind = 'curve';
        node.plots = [{ type: only === 'x' ? 'fx' : 'fy', fn, nslots: ctx.nslots.n, restrict }];
        this.finishCtxs(node, ctxs);
        return;
      }
      throw new EvalError(gfree.length > 1 ? 'Add = or an inequality to graph an expression with both x and y' : `'${gfree[0]}' is not defined. Define it, or use it as the parameter of a point (cos(t), sin(t))`);
    }
    // plain value
    const ctx = mk(new Map(), 0);
    const f = compile(body, ctx);
    const n = ctx.nslots.n;
    const restrict = restrictOf(ctx);
    node.kind = 'value';
    node.exec = () => {
      let v;
      try {
        const fr = new Array(n).fill(NaN);
        v = restrict && !restrict(fr) ? NaN : f(fr);
        node.runError = null;
      } catch (e) { v = NaN; node.runError = e.message; }
      const ch = !sameValue(node.value, v);
      node.value = v; node.valueText = fmtValue(v);
      return ch;
    };
    node.plots = [{ type: 'value', get: () => node.value, drag: tup.t === 'tuple' ? this.dragInfo(tup, item.text) : null, src: item.text, itemId: item.id }];
    this.finishCtxs(node, ctxs);
  }

  domainFns(node, item, mk, defMin, defMax) {
    const d = item.domain || {};
    const minT = d.min !== undefined && d.min !== '' ? d.min : defMin;
    const maxT = d.max !== undefined && d.max !== '' ? d.max : defMax;
    node.domain = { min: minT, max: maxT, defMin, defMax, err: null };
    const mkFn = (text) => {
      try {
        const { body, restrict } = parse(String(text), this.known);
        if (restrict.length || body.t === 'rel' || body.t === 'tilde') throw new Error('Enter a number or expression');
        const ctx = mk(new Map(), 0);
        const f = compile(body, ctx);
        const n = ctx.nslots.n;
        if (ctx.undef.size) node.domain.err = `'${[...ctx.undef][0]}' is not defined`;
        return () => { const v = f(new Array(n)); return typeof v === 'number' ? v : NaN; };
      } catch (e) {
        node.domain.err = e.message;
        return () => NaN;
      }
    };
    return { tmin: mkFn(minT), tmax: mkFn(maxT) };
  }

  dragInfo(tuple, src) {
    if (tuple.items.length !== 2) return null;
    const out = tuple.items.map((it) => {
      const n = strip(it);
      if (n.t === 'num' && n.pos !== undefined) return { kind: 'lit', pos: n.pos, end: n.end };
      if (n.t === 'neg' && strip(n.a).t === 'num' && strip(n.a).pos !== undefined) {
        const a = strip(n.a);
        let p = a.pos - 1;
        while (p >= 0 && src[p] === ' ') p--;
        if (src[p] === '-' || src[p] === '−') return { kind: 'lit', pos: p, end: a.end };
        return null;
      }
      if (n.t === 'var') return { kind: 'var', name: n.name };
      return null;
    });
    return out.some(Boolean) ? out : null;
  }

  /** Compute text edits for dragging a point descriptor to (wx, wy). */
  dragEdits(plot, wx, wy, decimals) {
    if (!plot.drag) return null;
    const lits = [], sliders = [];
    plot.drag.forEach((d, k) => {
      if (!d) return;
      const v = k === 0 ? wx : wy;
      if (d.kind === 'lit') lits.push({ pos: d.pos, end: d.end, text: numText(v, decimals) });
      else if (d.kind === 'var') {
        const node = this.nodes.find((nd) => nd.kind === 'slider' && nd.slider.name === d.name);
        if (node) sliders.push({ id: node.id, name: d.name, value: Math.min(node.slider.max, Math.max(node.slider.min, v)) });
      }
    });
    if (!lits.length && !sliders.length) return null;
    let text = null;
    if (lits.length) {
      text = plot.src;
      lits.sort((a, b) => b.pos - a.pos);
      for (const l of lits) text = text.slice(0, l.pos) + l.text + text.slice(l.end);
    }
    return { itemId: plot.itemId, text, sliders };
  }

  buildRegression(node, pa, stmt, mk, ctxs) {
    const reg = this.reg;
    const { a: lhs, b: rhs } = stmt.body;
    const params = pa.regParams;
    if (!params.length) throw new EvalError('Nothing to solve for. Add parameters, e.g.  y_1 ~ m x_1 + b');
    const ctxL = mk(new Map(), 0), ctxR = mk(new Map(), 0);
    const lf = compile(lhs, ctxL), rf = compile(rhs, ctxR);
    const pcells = params.map((p) => reg.cell(p));
    node.kind = 'regression';
    node.declNames = params.slice(); node.declCells = pcells;
    const listNames = [...freeNames(rhs).vars].filter((n) => !params.includes(n));
    node.lastParams = null;
    node.exec = () => {
      const before = pcells.map((c) => c.value);
      try {
        const fr = new Array(Math.max(ctxL.nslots.n, ctxR.nslots.n, 1)).fill(NaN);
        const y = lf(fr);
        if (!isArr(y)) throw new EvalError('The left side of ~ must be a list of values (like y_1)');
        const lists = listNames.map((n) => reg.cell(n).value).filter(isArr);
        const idx = [];
        for (let i = 0; i < y.length; i++) {
          if (typeof y[i] === 'number' && Number.isFinite(y[i]) && lists.every((L) => Number.isFinite(L[i]))) idx.push(i);
        }
        if (idx.length < 1) throw new EvalError('No data points to fit');
        const yy = idx.map((i) => y[i]);
        const predict = (p) => {
          for (let k = 0; k < pcells.length; k++) pcells[k].value = p[k];
          const m = rf(fr);
          if (!isArr(m)) return new Array(idx.length).fill(typeof m === 'number' ? m : NaN);
          if (m.length !== y.length) throw new EvalError('Lists in the model and data have different lengths');
          return idx.map((i) => m[i]);
        };
        // frequency-like parameters: hint with multiples of 2π / (range of the data)
        let extra = [];
        const L0 = lists.find((L) => L.length > 1);
        if (L0) {
          const fin = L0.filter(Number.isFinite);
          const range = Math.max(...fin) - Math.min(...fin);
          if (range > 0) extra = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 12].map((k) => (2 * Math.PI * k) / range);
        }
        const res = fitRegression(predict, yy, params.length, node.lastParams, extra);
        res.params.forEach((v, k) => { pcells[k].value = v; });
        node.lastParams = res.params;
        node.reg = { r2: res.r2, rmse: res.rmse, n: res.n, linear: res.linear, params: params.map((nm, k) => ({ name: nm, value: res.params[k] })) };
        node.runError = null;
        const present = listNames.filter((n) => isArr(reg.cell(n).value));
        if (present.length === 1) {
          const c3 = newCtx(reg, new Map([[present[0], 0]]), NFR);
          const curve = compile(rhs, c3);
          node.plots = [{ type: 'fx', fn: curve, nslots: c3.nslots.n, restrict: null }];
        } else node.plots = [];
      } catch (e) {
        node.runError = e.message;
        node.reg = null;
        node.plots = [];
        pcells.forEach((c) => { c.value = NaN; });
      }
      return pcells.some((c, k) => !sameValue(c.value, before[k]));
    };
    this.finishCtxs(node, ctxs, params);
  }

  buildTable(node, pa) {
    const reg = this.reg;
    const item = pa.item;
    node.kind = 'table';
    const ctxs = [];
    const cols = (item.cols || []).map((c, ci) => {
      const info = pa.cols[ci];
      const compiled = (c.cells || []).map((txt) => {
        const s = String(txt ?? '').trim();
        if (!s) return null;
        try {
          const r = this.parseCached(s);
          if (!r.ok) throw new EvalError(r.error.message);
          if (r.stmt.body.t === 'rel' || r.stmt.body.t === 'tilde' || r.stmt.restrict.length) throw new EvalError('Not a number');
          const ctx = newCtx(reg, new Map(), 0);
          ctxs.push(ctx);
          const f = compile(r.stmt.body, ctx);
          return { f, ctx };
        } catch (e) { return { err: e.message }; }
      });
      return { info, compiled, cell: info.ok ? reg.cell(info.name) : null };
    });
    node.cols = cols.map((c) => ({ name: c.info.name, err: c.info.err, cellErr: c.compiled.map((x) => (x && x.err) || null) }));
    node.declNames = cols.filter((c) => c.info.ok).map((c) => c.info.name);
    node.declCells = cols.filter((c) => c.info.ok).map((c) => c.cell);
    node.exec = () => {
      let changed = false;
      cols.forEach((c, ci) => {
        const vals = c.compiled.map((x, ri) => {
          if (!x) return NaN;
          if (x.err) return NaN;
          try {
            const v = x.f(new Array(x.ctx.nslots.n).fill(NaN));
            return typeof v === 'number' ? v : NaN;
          } catch (e) { node.cols[ci].cellErr[ri] = e.message; return NaN; }
        });
        if (c.cell) { if (!sameValue(c.cell.value, vals)) { c.cell.value = vals; changed = true; } }
      });
      return changed;
    };
    // plots: first valid column is x; others are y
    const first = cols.findIndex((c) => c.info.ok);
    if (first >= 0) {
      const xc = cols[first].cell;
      const palette = ['#2d70b3', '#c74440', '#388c46', '#6042a6', '#fa7e19', '#0fb5ae'];
      cols.forEach((c, ci) => {
        if (ci === first || !c.info.ok) return;
        const colColor = item.cols[ci].color || palette[(ci - 1) % palette.length];
        node.plots.push({
          type: 'tablecol', xs: () => (isArr(xc.value) ? xc.value : []), ys: () => (isArr(c.cell.value) ? c.cell.value : []),
          xcol: first, ycol: ci, itemId: item.id, color: item.color && ci === first + 1 ? item.color : colColor,
        });
      });
    }
    this.finishCtxs(node, ctxs, node.declNames);
  }

  // ---------- evaluation ----------
  depSig(node) {
    let s = '';
    for (const n of node.depNames) {
      const c = this.reg.cells.get(n);
      if (c) s += c.ver + ',';
      else { const f = this.reg.fns.get(n); s += (f ? f.ver : 0) + ','; }
    }
    return s;
  }

  tick() {
    let changed = false;
    for (const node of this.order) {
      if (!node.exec || node.cyc || node.depCyc) {
        if (node.cyc || node.depCyc) for (const c of node.declCells) { if (!Number.isNaN(c.value)) { c.value = NaN; c.ver++; changed = true; } }
        continue;
      }
      const sig = this.depSig(node);
      if (!node.dirty && sig === node.lastSig) continue;
      node.lastSig = sig; node.dirty = false;
      let ch;
      try { ch = node.exec(); } catch (e) { node.runError = e.message; ch = true; }
      if (ch) {
        changed = true;
        node.declCells.forEach((c) => c.ver++);
        node.declFns.forEach((f) => f.ver++);
      }
    }
    if (changed) this.version++;
    return changed;
  }

  setSlider(id, value) {
    const node = this.byId.get(id);
    if (!node || node.kind !== 'slider') return false;
    if (node.sliderValue === value) return false;
    node.sliderValue = value;
    node.dirty = true;
    this.tick();
    return true;
  }

  getCell(name) { return this.reg.cells.get(name); }

  /** Plain info object for the UI. */
  info(node) {
    let html = node.html;
    if (node.kind === 'slider' && node.sliderValue !== node.sliderParsed) {
      html = `${nameToHTML(node.slider.name)}<span class="mr">=</span><span class="mn">${esc(fmtNum(node.sliderValue, 8).replace('−', '-'))}</span>`;
    }
    return {
      kind: node.kind,
      error: node.error || node.runError || null,
      errorPos: node.errorPos,
      html,
      undef: node.undef,
      undefFns: node.undefFns,
      valueText: node.valueText,
      slider: node.slider ? { ...node.slider, value: node.sliderValue } : null,
      reg: node.reg,
      domain: node.domain,
      cols: node.cols,
      plotKinds: node.plots.map((p) => p.type),
    };
  }
}

export { callUser };

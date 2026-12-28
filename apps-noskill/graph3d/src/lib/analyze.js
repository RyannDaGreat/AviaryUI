// Row analysis: turns expression text into a typed "spec" the geometry builders understand.
import {
  ExprError, parse, inline, freeIds, genExpr, makeFn, toLatex, greekToAscii, fmtNum,
  FREE_VARS, CONSTS, RESERVED, BUILTIN_FUNCS, SPECIAL_FUNCS, ALL_FUNC_NAMES,
  num, id, bin, neg, call,
} from './expr.js';

const DEF_FUNC = /^\s*([A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)?)\s*\(\s*([A-Za-z0-9_,\s]*)\)\s*=(?!=)/;
const DEF_ASSIGN = /^\s*([A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)?)\s*=(?!=)/;

export const KIND_LABEL = {
  empty: '', note: 'Note', slider: 'Slider', const: 'Constant', func: 'Function', value: 'Value', error: 'Error',
  explicit: 'Explicit surface', surface: 'Parametric surface', polarsurf: 'Polar surface', cylsurf: 'Cylindrical surface',
  sphsurf: 'Spherical surface', curve: 'Parametric curve', polarcurve: 'Polar curve', tube: 'Tube', implicit: 'Implicit surface',
  field: 'Vector field', ode: 'Trajectory', points: 'Points', line: 'Polyline', arrow: 'Arrow',
};
export const SURFACE_KINDS = new Set(['explicit', 'surface', 'polarsurf', 'cylsurf', 'sphsurf', 'tube', 'implicit']);
export const CURVE_KINDS = new Set(['curve', 'polarcurve', 'ode', 'line', 'arrow']);
export const GRAPH_KINDS = new Set([...SURFACE_KINDS, ...CURVE_KINDS, 'field', 'points']);

const ARG_ORDER = ['u', 'v', 't', 's', 'r', 'theta', 'rho', 'phi', 'z'];

function sortArgs(vars) {
  return [...vars].sort((a, b) => ARG_ORDER.indexOf(a) - ARG_ORDER.indexOf(b));
}

function mkCtx(names, funcs) {
  return { names, funcs };
}

export function analyzeRows(rows, P) {
  const env = { defs: new Map(), funcs: new Map(), sliders: new Set(), P };
  const infos = new Map();

  // pass 1: find defined names
  const defNames = new Set();
  const funcNames = new Set();
  for (const row of rows) {
    const text = greekToAscii((row.text || '').trim());
    if (!text || text.startsWith('#')) continue;
    const mf = DEF_FUNC.exec(text);
    if (mf && !ALL_FUNC_NAMES.has(mf[1]) && !RESERVED.has(mf[1])) { funcNames.add(mf[1]); continue; }
    const ma = DEF_ASSIGN.exec(text);
    if (ma && !RESERVED.has(ma[1]) && !ALL_FUNC_NAMES.has(ma[1])) defNames.add(ma[1]);
  }
  const names = new Set([...FREE_VARS, ...Object.keys(CONSTS), ...defNames]);
  const funcs = new Set([...BUILTIN_FUNCS, ...SPECIAL_FUNCS, ...funcNames]);
  const ctx = mkCtx(names, funcs);

  // pass 2: parse everything, register definitions
  const parsed = new Map();
  const defined = new Set();
  for (const row of rows) {
    const text = (row.text || '').trim();
    const info = { kind: 'empty', latex: '', deps: [] };
    infos.set(row.id, info);
    if (!text) continue;
    if (text.startsWith('#')) { info.kind = 'note'; info.note = text.replace(/^#+\s*/, ''); continue; }
    let p;
    try {
      p = parse(text, ctx);
    } catch (e) {
      info.kind = 'error'; info.error = e.message;
      continue;
    }
    parsed.set(row.id, p);
    info.kind = 'pending';
    try { info.latex = toLatex(p.ast) + clausesLatex(p.clauses); } catch { info.latex = ''; }
    const a = p.ast;
    if (a.t === 'eq' && a.a.t === 'call' && funcNames.has(a.a.f) && a.a.args.every((x) => x.t === 'id')) {
      try {
        if (defined.has(a.a.f)) throw new ExprError(`‘${a.a.f}’ is already defined`);
        const params = a.a.args.map((x) => { if (x.t !== 'id') throw new ExprError('Function parameters must be plain names'); return x.n; });
        defined.add(a.a.f);
        env.funcs.set(a.a.f, { params, body: a.b });
        info.kind = 'func'; info.name = a.a.f;
      } catch (e) { info.kind = 'error'; info.error = e.message; }
      continue;
    }
    if (a.t === 'eq' && a.a.t === 'id' && defNames.has(a.a.n)) {
      const name = a.a.n;
      try {
        if (defined.has(name)) throw new ExprError(`‘${name}’ is already defined`);
        const ids = freeIds(a.b);
        for (const n of ids) {
          if (FREE_VARS.includes(n)) throw new ExprError(`A definition can’t use ‘${n}’. To plot, write z = …`);
        }
        defined.add(name);
        const onlyConsts = [...ids].every((n) => CONSTS[n] !== undefined);
        if (onlyConsts) {
          const { code } = genExpr(a.b, { args: new Set(), params: new Set() });
          const v = makeFn(code, [], P)();
          if (!Number.isFinite(v)) throw new ExprError('Slider value must be a finite number');
          P[name] = v;
          env.sliders.add(name);
          info.kind = 'slider'; info.name = name; info.value = v;
        } else {
          env.defs.set(name, a.b);
          info.kind = 'const'; info.name = name;
        }
      } catch (e) { info.kind = 'error'; info.error = e.message; }
    }
  }
  // sliders that vanished
  for (const k of Object.keys(P)) if (!env.sliders.has(k)) delete P[k];

  // pass 3: everything else
  for (const row of rows) {
    const info = infos.get(row.id);
    const p = parsed.get(row.id);
    if (!p || ['slider', 'func', 'error', 'note', 'empty'].includes(info.kind)) continue;
    try {
      if (info.kind === 'const') {
        const ast = inline(env.defs.get(info.name), env);
        const { code, deps } = genExpr(ast, { args: new Set(), params: env.sliders });
        info.fn = makeFn(code, [], P);
        info.deps = [...deps];
        info.valueFn = info.fn;
        continue;
      }
      const spec = classify(p, env);
      Object.assign(info, spec);
      info.deps = [...(spec.depSet || [])];
      delete info.depSet;
    } catch (e) {
      info.kind = 'error';
      info.error = e.message;
      if (e.unknown) info.unknown = e.unknown;
    }
  }
  return { env, infos };
}

function clausesLatex(cl) {
  if (!cl || !cl.length) return '';
  return cl.map((c) => `;\\ ${toLatex(id(c.name))}\\in\\left[${toLatex(c.lo)},\\,${toLatex(c.hi)}\\right]`).join('');
}

// ---------- classification ----------
function scan(ast, env) {
  const ids = freeIds(ast);
  const vars = new Set();
  for (const n of ids) {
    if (env.sliders.has(n) || CONSTS[n] !== undefined) continue;
    if (FREE_VARS.includes(n)) vars.add(n);
    else throw new ExprError(`Unknown variable ‘${n}’`, { unknown: n });
  }
  return vars;
}

function compile1(ast, args, env, deps) {
  const r = genExpr(ast, { args: new Set(args), params: env.sliders });
  r.deps.forEach((d) => deps.add(d));
  return { fn: makeFn(r.code, args, env.P), code: r.code };
}
function compileVec(items, args, env, deps) {
  const codes = items.map((it) => {
    const r = genExpr(it, { args: new Set(args), params: env.sliders });
    r.deps.forEach((d) => deps.add(d));
    return r.code;
  });
  return { fn: makeFn('[' + codes.join(',') + ']', args, env.P), codes };
}

function rangesFor(args, clauses, env, deps) {
  const out = {};
  for (const c of clauses) {
    if (!args.includes(c.name)) {
      throw new ExprError(`Range given for ‘${c.name}’, but this graph doesn’t use ${c.name}`);
    }
    const lo = compile1(inline(c.lo, env), [], env, deps).fn;
    const hi = compile1(inline(c.hi, env), [], env, deps).fn;
    out[c.name] = { lo, hi };
  }
  return out;
}

const cosA = (a) => call('cos', [a]);
const sinA = (a) => call('sin', [a]);
const mulA = (a, b) => bin('*', a, b);

function surfaceSpec(kind, args, comps, clauses, env, deps, extra) {
  const { fn, codes } = compileVec(comps, args, env, deps);
  return { kind, spec: { type: 'surface', args, fn, ranges: rangesFor(args, clauses, env, deps), comps: codes, ...extra }, depSet: deps };
}
function curveSpec(kind, args, comps, clauses, env, deps, extra) {
  const { fn } = compileVec(comps, args, env, deps);
  return { kind, spec: { type: 'curve', args, fn, ranges: rangesFor(args, clauses, env, deps), ...extra }, depSet: deps };
}

function tupleSpec(items, clauses, env, allowZ) {
  const deps = new Set();
  if (items.length < 2 || items.length > 3) throw new ExprError('A coordinate tuple needs 2 or 3 components');
  const inl = items.map((it) => inline(it, env));
  while (inl.length < 3) inl.push(num(0));
  const vars = new Set();
  inl.forEach((it) => scan(it, env).forEach((v) => vars.add(v)));
  for (const v of ['x', 'y', 'z']) {
    if (vars.has(v) && !(v === 'z' && allowZ)) {
      throw new ExprError(`Parametric graphs use u, v or t instead of ${v}. For z = f(x, y) write  z = …`);
    }
  }
  if (vars.size === 0) {
    const items3 = inl.map((it) => compile1(it, [], env, deps).fn);
    return { kind: 'points', spec: { type: 'points', items: [items3] }, depSet: deps };
  }
  if (vars.size > 2) throw new ExprError('At most two parameters (a curve has one, a surface has two)');
  const args = sortArgs(vars);
  if (args.length === 1) return curveSpec('curve', args, inl, clauses, env, deps);
  return surfaceSpec('surface', args, inl, clauses, env, deps);
}

function toCartesian(kind, args) {
  if (kind === 'cyl') {
    if (args.length !== 3) throw new ExprError('cyl(r, theta, z) needs 3 values');
    return [mulA(args[0], cosA(args[1])), mulA(args[0], sinA(args[1])), args[2]];
  }
  if (kind === 'sph') {
    if (args.length !== 3) throw new ExprError('sph(rho, theta, phi) needs 3 values');
    const [r, th, ph] = args;
    return [mulA(mulA(r, sinA(ph)), cosA(th)), mulA(mulA(r, sinA(ph)), sinA(th)), mulA(r, cosA(ph))];
  }
  if (args.length < 2 || args.length > 3) throw new ExprError('polar(r, theta) or polar(r, theta, z)');
  return [mulA(args[0], cosA(args[1])), mulA(args[0], sinA(args[1])), args[2] || num(0)];
}

function constTuple(ast, env, deps, what) {
  if (ast.t !== 'tuple' || ast.items.length < 2 || ast.items.length > 3) throw new ExprError(`${what} must be a point like (1, 2, 3)`);
  const items = ast.items.map((it) => {
    const i2 = inline(it, env);
    const v = scan(i2, env);
    if (v.size) throw new ExprError(`${what} can’t use ‘${[...v][0]}’`);
    return compile1(i2, [], env, deps).fn;
  });
  while (items.length < 3) items.push(() => 0);
  return items;
}

function classifyCall(ast, clauses, env) {
  const deps = new Set();
  const f = ast.f;
  const a = ast.args;
  if (f === 'cyl' || f === 'sph' || f === 'polar') {
    const comps = toCartesian(f, a);
    return tupleSpec(comps, clauses, env, f !== 'sph');
  }
  if (f === 'field') {
    let comps = a;
    if (a.length === 1 && a[0].t === 'tuple') comps = a[0].items;
    if (comps.length < 2 || comps.length > 3) throw new ExprError('field(Fx, Fy, Fz) takes 3 components');
    const inl = comps.map((c) => inline(c, env));
    while (inl.length < 3) inl.push(num(0));
    inl.forEach((c) => {
      const v = scan(c, env);
      for (const n of v) if (!['x', 'y', 'z'].includes(n)) throw new ExprError(`A vector field depends on x, y, z only (found ‘${n}’)`);
    });
    const { fn } = compileVec(inl, ['x', 'y', 'z'], env, deps);
    return { kind: 'field', spec: { type: 'field', fn, ranges: rangesFor(['x', 'y', 'z'], clauses, env, deps) }, depSet: deps };
  }
  if (f === 'ode') {
    if (a.length < 3 || a.length > 4 || a[0].t !== 'tuple') throw new ExprError('ode((fx, fy, fz), (x0, y0, z0), T) — a velocity field, a start point and a duration');
    const inl = a[0].items.map((c) => inline(c, env));
    while (inl.length < 3) inl.push(num(0));
    inl.forEach((c) => {
      for (const n of scan(c, env)) if (!['x', 'y', 'z', 't'].includes(n)) throw new ExprError(`A trajectory depends on x, y, z, t only (found ‘${n}’)`);
    });
    const { fn } = compileVec(inl, ['x', 'y', 'z', 't'], env, deps);
    const start = constTuple(a[1], env, deps, 'The start');
    const Tast = inline(a[2], env);
    if (scan(Tast, env).size) throw new ExprError('The duration must be a number');
    const T = compile1(Tast, [], env, deps).fn;
    let steps = null;
    if (a[3]) steps = compile1(inline(a[3], env), [], env, deps).fn;
    return { kind: 'ode', spec: { type: 'ode', fn, start, T, steps }, depSet: deps };
  }
  if (f === 'tube') {
    if (a.length !== 2 || a[0].t !== 'tuple') throw new ExprError('tube((x(t), y(t), z(t)), radius)');
    const inl = a[0].items.map((c) => inline(c, env));
    while (inl.length < 3) inl.push(num(0));
    const vars = new Set();
    inl.forEach((c) => scan(c, env).forEach((v) => vars.add(v)));
    if (vars.size !== 1) throw new ExprError('A tube follows a curve with exactly one parameter, e.g. t');
    const args = sortArgs(vars);
    const rAst = inline(a[1], env);
    for (const n of scan(rAst, env)) if (n !== args[0]) throw new ExprError(`The radius may only depend on ${args[0]}`);
    const { fn } = compileVec(inl, args, env, deps);
    const rad = compile1(rAst, args, env, deps).fn;
    return { kind: 'tube', spec: { type: 'tube', args, fn, rad, ranges: rangesFor(args, clauses, env, deps) }, depSet: deps };
  }
  if (f === 'line' || f === 'points') {
    if (a.length < (f === 'line' ? 2 : 1)) throw new ExprError(`${f}(…) needs ${f === 'line' ? 'at least two points' : 'at least one point'}`);
    const items = a.map((p) => constTuple(p, env, deps, 'Each item'));
    return { kind: f === 'line' ? 'line' : 'points', spec: { type: f === 'line' ? 'line' : 'points', items }, depSet: deps };
  }
  if (f === 'arrow') {
    if (a.length !== 2) throw new ExprError('arrow(from, to) takes two points');
    const items = a.map((p) => constTuple(p, env, deps, 'Each end'));
    return { kind: 'arrow', spec: { type: 'arrow', items }, depSet: deps };
  }
  return null;
}

function classify(parsed, env) {
  const { ast, clauses } = parsed;
  const deps = new Set();

  if (ast.t === 'call' && SPECIAL_FUNCS.has(ast.f)) {
    const r = classifyCall(ast, clauses, env);
    if (r) return r;
  }
  if (ast.t === 'tuple') return tupleSpec(ast.items, clauses, env, false);
  if (ast.t === 'list') {
    if (!ast.items.length || !ast.items.every((i) => i.t === 'tuple')) throw new ExprError('A list holds points like [(0,0,0), (1,2,3)]');
    const items = ast.items.map((p) => constTuple(p, env, deps, 'Each item'));
    return { kind: 'points', spec: { type: 'points', items }, depSet: deps };
  }
  if (ast.t === 'eq') {
    const L = ast.a;
    const R = inline(ast.b, env);
    if (L.t === 'tuple' || L.t === 'call' && SPECIAL_FUNCS.has(L.f)) throw new ExprError('Remove the ‘=’ to plot this');
    if (L.t === 'id' && ['x', 'y', 'z'].includes(L.n)) {
      const V = L.n;
      const vars = scan(R, env);
      const polar = [...vars].some((n) => n === 'r' || n === 'theta');
      const other = [...vars].filter((n) => !['x', 'y', 'z', 'r', 'theta'].includes(n));
      if (other.length) throw new ExprError(`‘${other[0]}’ isn’t a coordinate here. Use x, y, z (or r, theta for polar)`);
      if (polar && V === 'z') {
        if ([...vars].some((n) => ['x', 'y', 'z'].includes(n))) throw new ExprError('Don’t mix x, y with r, theta in one surface');
        const comps = [mulA(id('r'), cosA(id('theta'))), mulA(id('r'), sinA(id('theta'))), R];
        return surfaceSpec('polarsurf', ['r', 'theta'], comps, clauses, env, deps);
      }
      if (polar) throw new ExprError('Polar surfaces are written  z = f(r, theta)');
      if (!vars.has(V)) {
        const args = ['x', 'y', 'z'].filter((c) => c !== V);
        const comps = args.map((c) => id(c));
        comps.splice(['x', 'y', 'z'].indexOf(V), 0, R);
        return surfaceSpec('explicit', args, comps, clauses, env, deps, { axis: V });
      }
      return implicitSpec(bin('-', inline(L, env), R), env, clauses);
    }
    if (L.t === 'id' && L.n === 'r') {
      const vars = scan(R, env);
      for (const n of vars) if (!['theta', 'z'].includes(n)) throw new ExprError(`r = … may depend on theta and z only (found ‘${n}’)`);
      if (vars.has('z')) {
        const comps = [mulA(R, cosA(id('theta'))), mulA(R, sinA(id('theta'))), id('z')];
        return surfaceSpec('cylsurf', ['theta', 'z'], comps, clauses, env, deps);
      }
      const comps = [mulA(R, cosA(id('theta'))), mulA(R, sinA(id('theta'))), num(0)];
      return curveSpec('polarcurve', ['theta'], comps, clauses, env, deps);
    }
    if (L.t === 'id' && L.n === 'rho') {
      const vars = scan(R, env);
      for (const n of vars) if (!['theta', 'phi'].includes(n)) throw new ExprError(`rho = … may depend on theta and phi only (found ‘${n}’)`);
      const comps = [
        mulA(mulA(R, sinA(id('phi'))), cosA(id('theta'))),
        mulA(mulA(R, sinA(id('phi'))), sinA(id('theta'))),
        mulA(R, cosA(id('phi'))),
      ];
      return surfaceSpec('sphsurf', ['theta', 'phi'], comps, clauses, env, deps);
    }
    if (L.t === 'id' && ALL_FUNC_NAMES.has(L.n)) throw new ExprError(`‘${L.n}’ is a built-in function name; pick another name for this variable`);
    if (L.t === 'id' && FREE_VARS.includes(L.n)) throw new ExprError(`Can’t plot ‘${L.n} = …’. Try x, y, z, r or rho on the left`);
    return implicitSpec(bin('-', inline(L, env), R), env, clauses);
  }
  // bare expression
  const e = inline(ast, env);
  const vars = scan(e, env);
  if (vars.size === 0) {
    const { fn } = compile1(e, [], env, deps);
    return { kind: 'value', valueFn: fn, depSet: deps };
  }
  const has = (n) => vars.has(n);
  if ([...vars].every((n) => n === 'x' || n === 'y')) {
    const comps = [id('x'), id('y'), e];
    return surfaceSpec('explicit', ['x', 'y'], comps, clauses, env, deps, { axis: 'z' });
  }
  if ([...vars].every((n) => n === 'r' || n === 'theta')) {
    const comps = [mulA(id('r'), cosA(id('theta'))), mulA(id('r'), sinA(id('theta'))), e];
    return surfaceSpec('polarsurf', ['r', 'theta'], comps, clauses, env, deps);
  }
  if (has('z') && [...vars].every((n) => ['x', 'y', 'z'].includes(n))) return implicitSpec(e, env, clauses);
  throw new ExprError('Not sure how to plot this. Try  z = f(x, y),  (cos t, sin t, t)  or  x^2+y^2+z^2 = 4');
}

function implicitSpec(F, env, clauses) {
  const deps = new Set();
  const vars = scan(F, env);
  const bad = [...vars].filter((n) => !['x', 'y', 'z'].includes(n));
  if (bad.length) throw new ExprError(`Implicit surfaces use x, y, z only (found ‘${bad[0]}’)`);
  if (vars.size === 0) throw new ExprError('This equation has no x, y or z in it');
  const { fn, code } = compile1(F, ['x', 'y', 'z'], env, deps);
  return { kind: 'implicit', spec: { type: 'implicit', fn, code, ranges: rangesFor(['x', 'y', 'z'], clauses, env, deps) }, depSet: deps };
}

// Compile a colour expression for a row: args x,y,z,u,v,t (all numbers).
export function compileColorExpr(text, env) {
  const t = (text || '').trim();
  if (!t) return { fn: null };
  try {
    const ctx = mkCtx(new Set([...FREE_VARS, ...Object.keys(CONSTS), ...env.sliders, ...env.defs.keys()]), new Set([...BUILTIN_FUNCS, ...env.funcs.keys()]));
    const { ast } = parse(t, ctx);
    const e = inline(ast, env);
    const args = ['x', 'y', 'z', 'u', 'v', 't'];
    for (const n of freeIds(e)) {
      if (!args.includes(n) && !env.sliders.has(n) && CONSTS[n] === undefined) {
        if (FREE_VARS.includes(n)) throw new ExprError(`Colour expressions may use x, y, z, u, v, t (found ‘${n}’)`);
        throw new ExprError(`Unknown variable ‘${n}’`);
      }
    }
    const r = genExpr(e, { args: new Set(args), params: env.sliders });
    return { fn: makeFn(r.code, args, env.P), deps: [...r.deps] };
  } catch (err) {
    return { fn: null, error: err.message };
  }
}

export { fmtNum, neg };

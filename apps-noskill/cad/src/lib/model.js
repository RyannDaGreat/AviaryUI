// Parametric model rebuild: evaluates parameters, solves sketches, runs features on the solid kernel.
import { evalExpr, evalParams } from './expr.js';
import { solveSketch } from './solver.js';
import { sketchRegions, regionPolygons, byId } from './sketchgeom.js';
import { gearProfile } from './gear.js';
import { analyzeMesh, matchChain } from './meshprep.js';
import { edgeToolMesh } from './fillet.js';
import { getKernel } from './kernel.js';

export const BODY_COLORS = ['#8fb4d9', '#e0a96d', '#8cc9a2', '#c79ad9', '#d9847f', '#d9d27f'];

// ---------- small matrix helpers (column-major 4x4 as manifold expects) ----------
export const M4 = {
  id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  translate: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
  mul(a, b) {
    const r = new Array(16).fill(0);
    for (let c = 0; c < 4; c++)
      for (let rr = 0; rr < 4; rr++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += a[k * 4 + rr] * b[c * 4 + k];
        r[c * 4 + rr] = s;
      }
    return r;
  },
  rotAxis(axis, deg) {
    const l = Math.hypot(...axis) || 1;
    const [x, y, z] = axis.map((v) => v / l);
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), t = 1 - c;
    return [
      t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0,
      t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0,
      t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0,
      0, 0, 0, 1,
    ];
  },
  frame: (f) => [f.x[0], f.x[1], f.x[2], 0, f.y[0], f.y[1], f.y[2], 0, f.n[0], f.n[1], f.n[2], 0, f.o[0], f.o[1], f.o[2], 1],
};

export function stdFrame(name, offset = 0) {
  let f;
  if (name === 'XZ') f = { x: [1, 0, 0], y: [0, 0, 1], n: [0, -1, 0] };
  else if (name === 'YZ') f = { x: [0, 1, 0], y: [0, 0, 1], n: [1, 0, 0] };
  else f = { x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] };
  f.o = [f.n[0] * offset, f.n[1] * offset, f.n[2] * offset];
  return f;
}

export function frameFromFace(normal, point) {
  const n = normal;
  const l = Math.hypot(...n);
  const nn = n.map((v) => v / l);
  let z = [0, 0, 1];
  let x;
  if (Math.abs(nn[2]) > 0.999) x = [1, 0, 0];
  else {
    x = [z[1] * nn[2] - z[2] * nn[1], z[2] * nn[0] - z[0] * nn[2], z[0] * nn[1] - z[1] * nn[0]];
    const lx = Math.hypot(...x);
    x = x.map((v) => v / lx);
  }
  const y = [nn[1] * x[2] - nn[2] * x[1], nn[2] * x[0] - nn[0] * x[2], nn[0] * x[1] - nn[1] * x[0]];
  const d = nn[0] * point[0] + nn[1] * point[1] + nn[2] * point[2];
  return { o: [nn[0] * d, nn[1] * d, nn[2] * d], x, y, n: nn };
}

export function ensureSketchRefs(sk) {
  const have = new Set(sk.entities.map((e) => e.id));
  const add = (e) => { if (!have.has(e.id)) sk.entities.unshift(e); };
  add({ id: 'AY', type: 'line', a: 'AYa', b: 'AYb', ref: true });
  add({ id: 'AX', type: 'line', a: 'AXa', b: 'AXb', ref: true });
  add({ id: 'AYb', type: 'point', x: 0, y: 1e4, fixed: true, ref: true });
  add({ id: 'AYa', type: 'point', x: 0, y: -1e4, fixed: true, ref: true });
  add({ id: 'AXb', type: 'point', x: 1e4, y: 0, fixed: true, ref: true });
  add({ id: 'AXa', type: 'point', x: -1e4, y: 0, fixed: true, ref: true });
  add({ id: 'O', type: 'point', x: 0, y: 0, fixed: true, ref: true });
  return sk;
}

const DIM_TYPES = new Set(['distance', 'hdist', 'vdist', 'radius', 'diameter', 'angle']);
export const isDim = (c) => DIM_TYPES.has(c.type);

const analysisCache = new WeakMap();
export function meshOf(manifold) {
  const mesh = manifold.getMesh();
  const np = mesh.numProp;
  let positions;
  if (np === 3) positions = new Float32Array(mesh.vertProperties);
  else {
    const nv = mesh.vertProperties.length / np;
    positions = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = mesh.vertProperties[i * np + k];
  }
  const indices = new Uint32Array(mesh.triVerts);
  return { positions, indices };
}
export function analysisOf(manifold) {
  let a = analysisCache.get(manifold);
  if (!a) {
    const m = meshOf(manifold);
    a = { ...m, an: analyzeMesh(m.positions, m.indices) };
    analysisCache.set(manifold, a);
  }
  return a;
}

/** Resolve dimension expressions, regenerate parametric entities and run the solver. Mutates the sketch. */
export function prepareSketch(f, scope, msgs = [], solveOpts) {
  ensureSketchRefs(f);
  const fn = (expr, fb) => { try { return evalExpr(expr, scope); } catch (e) { msgs.push(`${e.message} in "${expr}"`); return fb; } };
  for (const c of f.constraints) {
    if (isDim(c) && c.expr !== undefined && c.expr !== '') c.value = fn(c.expr, c.value ?? 0);
  }
  for (const e of f.entities) {
    if (e.type === 'gear') {
      const g = (k, d) => fn(e[k] ?? String(d), d);
      try {
        e._poly = gearProfile({ module: g('module', 2), teeth: g('teeth', 20), pressure: g('pressure', 20), clearance: g('clearance', 0.25), backlash: g('backlash', 0) });
      } catch (err) { msgs.push('Gear: ' + err.message); e._poly = null; }
    }
  }
  return solveSketch(f, solveOpts);
}

// ---------- rebuild ----------
export function rebuild(project, opts = {}) {
  const K = getKernel();
  const { Manifold, CrossSection, Mesh } = K;
  const t0 = performance.now();
  const { scope, errors: paramErrors } = evalParams(project.params);
  const ctx = {
    bodies: [], tools: {}, sk: {}, status: {}, all: [], scope, paramErrors,
  };
  const track = (m) => { ctx.all.push(m); return m; };
  const rollback = opts.rollback ?? project.features.length;

  const fnum = (expr, fb, f) => {
    try { return evalExpr(expr, scope); } catch (e) { f.msgs.push(`${e.message} in "${expr}"`); return fb; }
  };
  const bbox = () => {
    let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const b of ctx.bodies) {
      const bb = b.m.boundingBox();
      for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], bb.min[i]); mx[i] = Math.max(mx[i], bb.max[i]); }
    }
    if (!ctx.bodies.length) { mn = [-50, -50, -50]; mx = [50, 50, 50]; }
    return { min: mn, max: mx, diag: Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) };
  };
  const touches = (a, b) => {
    const bb1 = a.boundingBox(), bb2 = b.boundingBox();
    for (let i = 0; i < 3; i++) if (bb1.max[i] < bb2.min[i] - 1e-6 || bb2.max[i] < bb1.min[i] - 1e-6) return false;
    const u = track(a.add(b));
    const parts = (m) => { const d = m.decompose(); const n = d.length; d.forEach((x) => x.delete()); return n; };
    return parts(u) < parts(a) + parts(b) || u.volume() < a.volume() + b.volume() - 1e-6;
  };

  function applyOp(op, tool, target, id, name) {
    const bodies = ctx.bodies;
    if (op === 'new' || bodies.length === 0) {
      if (op === 'cut' || op === 'intersect') { if (bodies.length === 0) throw new Error('Nothing to ' + op + ' — create a body first'); }
      bodies.push({ id, name, m: track(tool) });
      return;
    }
    const sel = target && target !== 'all' && target !== 'auto' ? bodies.filter((b) => b.id === target) : bodies;
    if (op === 'join') {
      if (target && target !== 'all' && target !== 'auto') {
        if (!sel.length) throw new Error('Target body not found');
        sel[0].m = track(sel[0].m.add(tool));
        return;
      }
      if (bodies.length === 1) { bodies[0].m = track(bodies[0].m.add(tool)); return; }
      const hit = bodies.filter((b) => touches(b.m, tool));
      if (!hit.length) { bodies.push({ id, name, m: track(tool) }); return; }
      let u = tool;
      for (const b of hit) u = track(u.add(b.m));
      hit[0].m = u;
      for (const b of hit.slice(1)) bodies.splice(bodies.indexOf(b), 1);
      return;
    }
    if (!sel.length) throw new Error('Target body not found');
    for (const b of sel) {
      const bb = b.m.boundingBox(), tb = tool.boundingBox();
      let disjoint = false;
      for (let i = 0; i < 3; i++) if (bb.max[i] < tb.min[i] - 1e-6 || tb.max[i] < bb.min[i] - 1e-6) disjoint = true;
      if (op === 'cut') { if (!disjoint) b.m = track(b.m.subtract(tool)); }
      else if (op === 'intersect') b.m = track(b.m.intersect(tool));
    }
    ctx.bodies = bodies.filter((b) => !b.m.isEmpty());
  }

  function resolveFrame(f, sk) {
    const off = fnum(sk.plane?.offset ?? '0', 0, f);
    if (sk.plane?.kind === 'face') {
      const fr = sk.plane.frame;
      const frame = { o: fr.o.slice(), x: fr.x.slice(), y: fr.y.slice(), n: fr.n.slice() };
      // re-attach to the moved face (parametric follow)
      const at = sk.plane.attach;
      if (at && ctx.bodies.length) {
        let best = null, bs = Infinity;
        for (const b of ctx.bodies) {
          const a = analysisOf(b.m).an;
          for (const face of a.faces) {
            const dn = face.normal[0] * at.n[0] + face.normal[1] * at.n[1] + face.normal[2] * at.n[2];
            if (dn < 0.999) continue;
            const dPlane = Math.abs(at.n[0] * (face.centroid[0] - at.c[0]) + at.n[1] * (face.centroid[1] - at.c[1]) + at.n[2] * (face.centroid[2] - at.c[2]));
            const dIn = Math.hypot(face.centroid[0] - at.c[0], face.centroid[1] - at.c[1], face.centroid[2] - at.c[2]);
            const s = dPlane + 0.02 * dIn - 1e-6 * face.area;
            if (s < bs) { bs = s; best = face; }
          }
        }
        if (best && bs < 500) {
          const dd = at.n[0] * (best.centroid[0] - frame.o[0]) + at.n[1] * (best.centroid[1] - frame.o[1]) + at.n[2] * (best.centroid[2] - frame.o[2]);
          if (Math.abs(dd) > 1e-9) {
            for (let i = 0; i < 3; i++) frame.o[i] += frame.n[i] * dd;
            sk.plane.frame = { o: frame.o.slice(), x: frame.x, y: frame.y, n: frame.n };
          }
          at.c = best.centroid.slice();
        }
      }
      for (let i = 0; i < 3; i++) frame.o[i] += frame.n[i] * off;
      return frame;
    }
    return stdFrame(sk.plane?.name || 'XY', off);
  }

  function doSketch(f) {
    const frame = resolveFrame(f, f);
    const r = prepareSketch(f, scope, f.msgs);
    const g = sketchRegions(f);
    ctx.sk[f.id] = { frame, regions: g.regions, open: g.open, solve: r, feature: f };
    if (!r.ok) f.msgs.push(r.status === 'conflict' ? 'Sketch constraints conflict' : 'Sketch not solved');
    if (g.open.length && !g.regions.length) f.msgs.push('Sketch has no closed profile (open curves)');
  }

  function regionsFor(f, info) {
    let rs = info.regions;
    if (f.regions !== 'all' && Array.isArray(f.regions)) rs = rs.filter((r) => f.regions.includes(r.id));
    if (!rs.length) throw new Error('No closed profile in sketch "' + (info.feature.name || '') + '"');
    return rs;
  }
  const toCS = (rs, map) => {
    const polys = [];
    for (const r of rs) {
      const mr = map ? { outer: r.outer.map(map), holes: r.holes.map((h) => h.map(map)) } : r;
      polys.push(...regionPolygons(mr));
    }
    return track(new CrossSection(polys));
  };

  function doExtrude(f) {
    const info = ctx.sk[f.sketch];
    if (!info) throw new Error('Sketch not found');
    const rs = regionsFor(f, info);
    const cs = toCS(rs);
    let d = fnum(f.dist, 10, f), d2 = fnum(f.dist2 ?? '0', 0, f);
    const mode = f.mode || 'one';
    if (mode === 'through') { d = bbox().diag * 2 + 200; }
    if (!(Math.abs(d) > 1e-9) && mode !== 'two') throw new Error('Extrude distance is zero');
    let z0, z1;
    if (mode === 'sym') { z0 = -d / 2; z1 = d / 2; }
    else if (mode === 'two') { z0 = -d2; z1 = d; }
    else if (mode === 'through' && f.op === 'cut' && f.both) { z0 = -d; z1 = d; }
    else { z0 = 0; z1 = d; }
    if (f.reverse) { const a = -z1, b = -z0; z0 = a; z1 = b; }
    if (z0 > z1) { const t = z0; z0 = z1; z1 = t; }
    const h = z1 - z0;
    const taper = fnum(f.taper ?? '0', 0, f);
    let solid;
    if (Math.abs(taper) > 1e-6) {
      const b = cs.bounds();
      const cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2;
      const w = Math.min(b.max[0] - b.min[0], b.max[1] - b.min[1]);
      const sc = Math.max(0.02, 1 - (2 * h * Math.tan((taper * Math.PI) / 180)) / w);
      const c2 = track(cs.translate(-cx, -cy));
      solid = track(c2.extrude(h, 0, 0, sc));
      solid = track(solid.translate(cx, cy, 0));
    } else solid = track(cs.extrude(h));
    solid = track(solid.translate(0, 0, z0));
    const tool = track(solid.transform(M4.frame(info.frame)));
    ctx.tools[f.id] = { tool, op: f.op || 'new', target: f.target, name: f.name };
    applyOp(f.op || 'new', tool, f.target, f.id, f.name);
  }

  function doRevolve(f) {
    const info = ctx.sk[f.sketch];
    if (!info) throw new Error('Sketch not found');
    const rs = regionsFor(f, info);
    const sk = info.feature;
    const m = byId(sk);
    const ax = m.get(f.axis || 'AY');
    if (!ax || ax.type !== 'line') throw new Error('Pick a line in the sketch as the revolve axis');
    const a = m.get(ax.a), b = m.get(ax.b);
    let ux = b.x - a.x, uy = b.y - a.y;
    const ul = Math.hypot(ux, uy);
    if (ul < 1e-9) throw new Error('Axis has zero length');
    ux /= ul; uy /= ul;
    let rx = uy, ry = -ux;
    // choose side with profile
    let sum = 0, cnt = 0;
    for (const r of rs) for (const p of r.outer) { sum += (p[0] - a.x) * rx + (p[1] - a.y) * ry; cnt++; }
    if (sum < 0) { rx = -rx; ry = -ry; }
    const map = (p) => [(p[0] - a.x) * rx + (p[1] - a.y) * ry, (p[0] - a.x) * ux + (p[1] - a.y) * uy];
    const cs = toCS(rs, map);
    let angle = fnum(f.angle ?? '360', 360, f);
    angle = Math.max(1, Math.min(360, Math.abs(angle)));
    const segs = Math.max(12, Math.ceil(120 * (angle / 360)));
    let rev = track(cs.revolve(120, angle));
    void segs;
    if (f.reverse && angle < 360) rev = track(rev.rotate([0, 0, -angle]));
    const fr = info.frame;
    const r3 = [rx * fr.x[0] + ry * fr.y[0], rx * fr.x[1] + ry * fr.y[1], rx * fr.x[2] + ry * fr.y[2]];
    const u3 = [ux * fr.x[0] + uy * fr.y[0], ux * fr.x[1] + uy * fr.y[1], ux * fr.x[2] + uy * fr.y[2]];
    const w3 = [u3[1] * r3[2] - u3[2] * r3[1], u3[2] * r3[0] - u3[0] * r3[2], u3[0] * r3[1] - u3[1] * r3[0]];
    const o3 = [0, 1, 2].map((i) => fr.o[i] + a.x * fr.x[i] + a.y * fr.y[i]);
    const mat = [...r3, 0, ...w3, 0, ...u3, 0, ...o3, 1];
    const tool = track(rev.transform(mat));
    ctx.tools[f.id] = { tool, op: f.op || 'new', target: f.target, name: f.name };
    applyOp(f.op || 'new', tool, f.target, f.id, f.name);
  }

  function dirVec(d) {
    if (Array.isArray(d)) return d.map((v) => evalExpr(v, scope));
    if (d === 'X') return [1, 0, 0];
    if (d === 'Y') return [0, 1, 0];
    if (d === '-X') return [-1, 0, 0];
    if (d === '-Y') return [0, -1, 0];
    if (d === '-Z') return [0, 0, -1];
    return [0, 0, 1];
  }

  function doPattern(f) {
    const src = ctx.tools[f.source];
    if (!src) throw new Error('Pattern source must be an extrude/revolve feature (that is not suppressed)');
    const count = Math.max(1, Math.round(fnum(f.count ?? '2', 2, f)));
    if (count > 400) throw new Error('Too many instances');
    const copies = [];
    if (f.kind === 'circular') {
      const axis = dirVec(f.dir || 'Z');
      const c = [fnum(f.cx ?? '0', 0, f), fnum(f.cy ?? '0', 0, f), fnum(f.cz ?? '0', 0, f)];
      const ang = fnum(f.angle ?? '360', 360, f);
      const step = Math.abs(ang - 360) < 1e-9 ? ang / count : count > 1 ? ang / (count - 1) : 0;
      for (let i = 1; i < count; i++) {
        const R = M4.rotAxis(axis, step * i);
        const mat = M4.mul(M4.translate(c[0], c[1], c[2]), M4.mul(R, M4.translate(-c[0], -c[1], -c[2])));
        copies.push(mat);
      }
    } else {
      const dir = dirVec(f.dir || 'X');
      const dl = Math.hypot(...dir) || 1;
      const sp = fnum(f.spacing ?? '10', 10, f);
      const count2 = Math.max(1, Math.round(fnum(f.count2 ?? '1', 1, f)));
      const sp2 = fnum(f.spacing2 ?? '10', 10, f);
      const dir2 = dirVec(f.dir2 || 'Y');
      const d2l = Math.hypot(...dir2) || 1;
      for (let j = 0; j < count2; j++)
        for (let i = 0; i < count; i++) {
          if (!i && !j) continue;
          copies.push(M4.translate(
            (dir[0] / dl) * sp * i + (dir2[0] / d2l) * sp2 * j,
            (dir[1] / dl) * sp * i + (dir2[1] / d2l) * sp2 * j,
            (dir[2] / dl) * sp * i + (dir2[2] / d2l) * sp2 * j));
        }
    }
    const op = src.op === 'new' ? 'join' : src.op;
    if (src.op === 'new' && ctx.bodies.length > 1) {
      // keep copies as separate bodies if the source was a separate body
    }
    copies.forEach((mat, i) => {
      const t = track(src.tool.transform(mat));
      applyOp(src.op === 'new' ? 'new' : op, t, src.target, `${f.id}_${i + 1}`, `${f.name} ${i + 2}`);
    });
  }

  function mirrorTool(m, plane, off) {
    const nv = plane === 'XY' ? [0, 0, 1] : plane === 'XZ' ? [0, 1, 0] : [1, 0, 0];
    const sh = [nv[0] * off, nv[1] * off, nv[2] * off];
    let t = track(m.translate(-sh[0], -sh[1], -sh[2]));
    t = track(t.mirror(nv));
    return track(t.translate(sh[0], sh[1], sh[2]));
  }

  function doMirror(f) {
    const off = fnum(f.offset ?? '0', 0, f);
    if (f.source && f.source !== 'body') {
      const src = ctx.tools[f.source];
      if (!src) throw new Error('Mirror source must be an extrude/revolve feature');
      const t = mirrorTool(src.tool, f.plane || 'YZ', off);
      applyOp(src.op === 'new' ? 'new' : src.op, t, src.target, f.id, f.name);
    } else {
      const sel = f.target && f.target !== 'all' ? ctx.bodies.filter((b) => b.id === f.target) : ctx.bodies.slice();
      if (!sel.length) throw new Error('No body to mirror');
      for (const b of sel) {
        const mm = mirrorTool(b.m, f.plane || 'YZ', off);
        b.m = track(b.m.add(mm));
      }
    }
  }

  function doMove(f) {
    const sel = f.target && f.target !== 'all' ? ctx.bodies.filter((b) => b.id === f.target) : ctx.bodies;
    if (!sel.length) throw new Error('Body to move not found');
    const v = (k) => fnum(f[k] ?? '0', 0, f);
    const t = [v('tx'), v('ty'), v('tz')], r = [v('rx'), v('ry'), v('rz')];
    for (const b of sel) {
      const bb = b.m.boundingBox();
      const c = [0, 1, 2].map((i) => (bb.min[i] + bb.max[i]) / 2);
      let R = M4.id();
      R = M4.mul(M4.rotAxis([1, 0, 0], r[0]), R);
      R = M4.mul(M4.rotAxis([0, 1, 0], r[1]), R);
      R = M4.mul(M4.rotAxis([0, 0, 1], r[2]), R);
      const mat = M4.mul(M4.translate(t[0] + c[0], t[1] + c[1], t[2] + c[2]), M4.mul(R, M4.translate(-c[0], -c[1], -c[2])));
      b.m = track(b.m.transform(mat));
    }
  }

  function doFillet(f) {
    const size = fnum(f.size ?? '1', 1, f);
    if (!(size > 0)) throw new Error('Size must be positive');
    const mode = f.mode === 'chamfer' ? 'chamfer' : 'fillet';
    const sel = f.target && f.target !== 'all' ? ctx.bodies.filter((b) => b.id === f.target) : ctx.bodies;
    if (!sel.length) throw new Error('Target body not found');
    if (!f.edges?.length) throw new Error('Select one or more edges');
    let applied = 0;
    const missing = [];
    for (const b of sel) {
      const an = analysisOf(b.m).an;
      const cuts = [], adds = [];
      for (const ref of f.edges) {
        const ch = matchChain(an.chains, ref);
        if (!ch) { missing.push(ref); continue; }
        const mesh = edgeToolMesh(ch, size, mode);
        if (!mesh) { f.msgs.push('Edge too short or degenerate for this size'); continue; }
        const tm = new Mesh({ numProp: 3, vertProperties: mesh.verts, triVerts: mesh.tris });
        let tool;
        try { tool = track(new Manifold(tm)); } catch (e) { f.msgs.push('Cutter invalid: ' + e.message); continue; }
        (mesh.add ? adds : cuts).push(tool);
        applied++;
      }
      let m = b.m;
      if (cuts.length) m = track(m.subtract(cuts.length > 1 ? track(Manifold.union(cuts)) : cuts[0]));
      if (adds.length) m = track(m.add(adds.length > 1 ? track(Manifold.union(adds)) : adds[0]));
      b.m = m;
    }
    if (!applied) throw new Error('Selected edges were not found — re-select them');
    if (missing.length) f.msgs.push(`${missing.length} edge(s) no longer exist`);
  }

  const lim = Math.min(rollback, project.features.length);
  project.features.forEach((feat, idx) => {
    feat.msgs = [];
    const st = { state: 'ok', msg: '' };
    ctx.status[feat.id] = st;
    if (idx >= lim) { st.state = 'rolled'; return; }
    if (feat.suppressed) { st.state = 'suppressed'; return; }
    try {
      switch (feat.type) {
        case 'sketch': doSketch(feat); break;
        case 'extrude': doExtrude(feat); break;
        case 'revolve': doRevolve(feat); break;
        case 'fillet': doFillet(feat); break;
        case 'pattern': doPattern(feat); break;
        case 'mirror': doMirror(feat); break;
        case 'move': doMove(feat); break;
        default: throw new Error('Unknown feature type ' + feat.type);
      }
      if (feat.msgs.length) { st.state = 'warn'; st.msg = feat.msgs.join('; '); }
    } catch (e) {
      st.state = 'error';
      st.msg = (e && e.message) || String(e);
      if (e && e.code) st.msg += ` (${e.code})`;
    }
    delete feat.msgs;
  });

  // clean up: delete everything not owned by final bodies
  const keep = new Set(ctx.bodies.map((b) => b.m));
  for (const m of ctx.all) if (!keep.has(m)) { try { m.delete(); } catch { /* already */ } }
  ctx.bodies.forEach((b, i) => { b.color = BODY_COLORS[i % BODY_COLORS.length]; });
  ctx.all = [];
  ctx.tools = {};
  ctx.ms = performance.now() - t0;
  return ctx;
}

export function disposeResult(res) {
  if (!res) return;
  for (const b of res.bodies) { try { b.m.delete(); } catch { /* ignore */ } }
  res.bodies = [];
}

export function bodyStats(res) {
  let vol = 0, area = 0;
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const b of res.bodies) {
    vol += b.m.volume();
    area += b.m.surfaceArea();
    const bb = b.m.boundingBox();
    for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], bb.min[i]); mx[i] = Math.max(mx[i], bb.max[i]); }
  }
  if (!res.bodies.length) return { vol: 0, area: 0, min: [0, 0, 0], max: [0, 0, 0] };
  return { vol, area, min: mn, max: mx };
}

// Engine: keeps the 3D scene in sync with the document (rows, bounds, view, clip).
import { analyzeRows, compileColorExpr, SURFACE_KINDS, GRAPH_KINDS } from './analyze.js';
import {
  resolveRange, buildSurface, buildCurve, buildOde, buildTube, finishCurve,
} from './geom.js';
import { surfaceObject, curveObject, pointsObject, fieldObject } from './objects.js';
import { runImplicit } from './implicit-core.js';

const RES = {
  surf: [48, 96, 160, 256],
  tubeT: [100, 220, 420, 700],
  tubeR: [12, 24, 32, 40],
  curve: [300, 900, 2500, 8000],
  ode: [2000, 6000, 15000, 40000],
  imp: [40, 64, 96, 128],
};

function numOrNull(s) {
  if (s === '' || s === null || s === undefined) return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
}

export class Engine {
  constructor(scene, hooks = {}) {
    this.S = scene;
    this.hooks = hooks;
    this.P = {};
    this.env = null;
    this.infos = new Map();
    this.built = new Map();
    this.status = new Map();
    this.jobId = 0;
    this.pending = new Map();
    this.inflight = null;
    this.lastInteractive = 0;
    this.scheduled = false;
    this.doc = null;
    this.keys = { bounds: '', view: '', clip: '', theme: '' };
    this.timer = null;
    this.initWorker();
  }

  initWorker() {
    this.worker = null;
    try {
      this.worker = new Worker(new URL('./implicit.worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = (ev) => this.onWorker(ev.data);
      this.worker.onerror = (ev) => {
        console.warn('worker failed', ev);
        this.hooks.toast && this.hooks.toast('Background worker failed; implicit surfaces are computed on the main thread instead.', 'warn');
        try { this.worker.terminate(); } catch { /* ignore */ }
        this.worker = null;
        this.inflight = null;
        this.schedule(true);
      };
    } catch (e) {
      console.warn('Worker unavailable', e);
      this.worker = null;
      this.hooks.toast && this.hooks.toast('Web Workers are unavailable here; implicit surfaces are computed on the main thread.', 'warn');
    }
  }

  markInteractive() {
    this.lastInteractive = performance.now();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.schedule(true), 380);
  }

  schedule() {
    if (this.scheduled) return;
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      if (this.doc) this.update(this.doc);
    });
  }

  setDoc(doc) { this.doc = doc; this.schedule(); }

  update(doc) {
    this.doc = doc;
    const S = this.S;
    // scene-level settings
    const bk = JSON.stringify([doc.bounds, doc.equal]);
    const boundsChanged = bk !== this.keys.bounds;
    const themeChanged = (doc.theme || 'dark') !== this.keys.theme;
    if (themeChanged) { this.keys.theme = doc.theme || 'dark'; S.setTheme(this.keys.theme); }
    if (boundsChanged) { this.keys.bounds = bk; S.setBounds(doc.bounds, doc.equal); }
    const vk = JSON.stringify(doc.view);
    if (vk !== this.keys.view) { this.keys.view = vk; S.setViewOptions(doc.view); }
    const ck = JSON.stringify(doc.clip);
    if (ck !== this.keys.clip) { this.keys.clip = ck; S.setClipBox(doc.clip); }

    const { env, infos } = analyzeRows(doc.rows, this.P);
    this.env = env;
    this.infos = infos;
    const bounds = doc.bounds;
    const envSig = doc.rows.filter((r) => { const i = infos.get(r.id); return i && (i.kind === 'const' || i.kind === 'func'); }).map((r) => r.text).join('\n');
    const interactive = performance.now() - this.lastInteractive < 400;
    const live = new Set();
    let tris = 0;

    for (const row of doc.rows) {
      const info = infos.get(row.id);
      live.add(row.id);
      if (!info) continue;
      if (info.kind === 'value' || info.kind === 'const') {
        try { info.value = info.valueFn ? info.valueFn() : undefined; } catch { info.value = NaN; }
      }
      if (!GRAPH_KINDS.has(info.kind) || !row.visible) { this.dropBuilt(row.id); if (!GRAPH_KINDS.has(info.kind)) this.status.delete(row.id); continue; }

      const res = Math.max(0, Math.min(3, row.res ?? 1));
      const colorRes = compileColorExpr(row.cexpr, env);
      info.colorError = colorRes.error || null;
      const geomKey = [row.text, res, bk, envSig, info.kind === 'implicit' ? (interactive ? 'lo' : 'hi') : ''].join('|');
      const depVals = (info.deps || []).map((d) => this.P[d]).join(',');
      const cDeps = (colorRes.deps || []).map((d) => this.P[d]).join(',');
      const style = this.styleOf(row, info, colorRes.fn);
      const styleKey = JSON.stringify({ ...style, colorFn: !!style.colorFn, colorExpr: row.cexpr, cDeps, theme: doc.theme });
      let b = this.built.get(row.id);
      const needGeom = !b || b.geomKey !== geomKey || b.depVals !== depVals || (b.lowres && !interactive && info.kind === 'implicit');
      if (needGeom) {
        b = { ...(b || {}), geomKey, depVals, styleKey, style, lowres: interactive && info.kind === 'implicit', data: b ? b.data : null };
        this.built.set(row.id, b);
        try {
          this.buildGeometry(row, info, b, res, interactive);
        } catch (e) {
          console.error(e);
          this.status.set(row.id, { level: 'error', msg: 'Could not build: ' + e.message });
        }
      } else if (b.styleKey !== styleKey) {
        b.styleKey = styleKey;
        if (b.data) this.makeObject(row, info, b, style);
      }
      b.style = style;
      const obj = S.objects.get(row.id);
      if (obj) { obj.root.visible = !!row.visible; tris += obj.tris || 0; }
    }
    for (const id of [...this.built.keys()]) if (!live.has(id)) { this.dropBuilt(id); this.status.delete(id); }
    S.needsRender = true;
    this.hooks.onInfos && this.hooks.onInfos(infos, this.status);
    this.hooks.onStats && this.hooks.onStats({ tris: S.triangleCount() });
  }

  dropBuilt(id) {
    this.built.delete(id);
    this.S.removeObject(id);
    this.pending.delete(id);
  }

  styleOf(row, info, colorFn) {
    return {
      rowId: row.id,
      color: row.color,
      opacity: row.opacity ?? 1,
      style: row.style || 'surface',
      cmode: row.cmode || 'solid',
      cmap: row.cmap || 'viridis',
      colorFn: row.cmode === 'custom' ? colorFn : null,
      cmin: numOrNull(row.cmin),
      cmax: numOrNull(row.cmax),
      contours: row.contours | 0,
      contourProj: !!row.contourProj,
      proj: { z: !!row.projZ, x: !!row.projX, y: !!row.projY },
      width: row.width ?? 3,
      size: row.size ?? 5,
      label: !!row.label,
      density: row.density ?? 7,
      scale: row.vscale ?? 1,
      normalize: !!row.vnorm,
      arrowHead: info.kind === 'arrow',
    };
  }

  buildGeometry(row, info, b, res, interactive) {
    const bounds = this.doc.bounds;
    const spec = info.spec;
    const t0 = performance.now();
    const st = this.statusFor(row.id);
    st.msg = ''; st.level = '';
    switch (info.kind) {
      case 'explicit': case 'surface': case 'polarsurf': case 'cylsurf': case 'sphsurf': {
        const rngs = spec.args.map((a) => resolveRange(spec, a, bounds));
        const N = RES.surf[res];
        b.data = buildSurface(spec, rngs, N, N, bounds);
        if (!b.data.index.length) { st.level = 'warn'; st.msg = 'Nothing to draw inside the current bounds.'; }
        break;
      }
      case 'tube': {
        const rng = resolveRange(spec, spec.args[0], bounds);
        b.data = buildTube(spec, rng, RES.tubeT[res], RES.tubeR[res], bounds);
        if (!b.data.index.length) { st.level = 'warn'; st.msg = 'The tube’s centre curve has undefined points.'; }
        break;
      }
      case 'curve': case 'polarcurve': {
        const rng = resolveRange(spec, spec.args[0], bounds);
        b.data = buildCurve(spec, rng, RES.curve[res], bounds);
        break;
      }
      case 'ode': {
        b.data = buildOde(spec, RES.ode[res], bounds);
        break;
      }
      case 'line': case 'arrow': {
        const pts = spec.items.map((it) => it.map((f) => f()));
        b.data = polyData(pts, bounds);
        break;
      }
      case 'points': {
        b.data = { pts: spec.items.map((it) => it.map((f) => f())) };
        break;
      }
      case 'field': {
        b.data = { field: true };
        break;
      }
      case 'implicit': {
        this.requestImplicit(row, info, b, res, interactive);
        return;
      }
      default: return;
    }
    st.ms = Math.round(performance.now() - t0);
    this.makeObject(row, info, b, b.style || this.styleOf(row, info, null));
    // style might need the proper colour fn; recompute
  }

  statusFor(id) {
    let s = this.status.get(id);
    if (!s) { s = { level: '', msg: '', ms: 0 }; this.status.set(id, s); }
    return s;
  }

  makeObject(row, info, b, style) {
    const S = this.S;
    const bounds = this.doc.bounds;
    let obj = null;
    const spec = info.spec;
    // refresh the style (colour function) in case this call came straight from geometry building
    if (!style.colorFn && row.cmode === 'custom') {
      const c = compileColorExpr(row.cexpr, this.env);
      style = { ...style, colorFn: c.fn };
    }
    b.styleKey = b.styleKey || '';
    if (SURFACE_KINDS.has(info.kind)) {
      obj = surfaceObject(S, b.data, style, bounds, info.kind === 'implicit');
    } else if (info.kind === 'points') {
      obj = pointsObject(S, b.data.pts, style);
    } else if (info.kind === 'field') {
      const ranges = { x: resolveRange(spec, 'x', bounds), y: resolveRange(spec, 'y', bounds), z: resolveRange(spec, 'z', bounds) };
      obj = fieldObject(S, spec, style, bounds, ranges);
    } else {
      obj = curveObject(S, b.data, style, bounds);
    }
    if (obj) {
      obj.root.visible = !!row.visible;
      S.addObject(row.id, obj);
      const st = this.statusFor(row.id);
      if (info.kind === 'ode' && b.data.ok.some((v) => !v)) { st.level = 'warn'; st.msg = 'The trajectory left the computable range and was stopped.'; }
      if (info.kind === 'field' && obj.maxMag === 0) { st.level = 'warn'; st.msg = 'The field is zero everywhere in range.'; }
    }
    this.hooks.onStats && this.hooks.onStats({ tris: S.triangleCount() });
    this.hooks.onInfos && this.hooks.onInfos(this.infos, this.status);
  }

  // ---------- implicit surfaces (worker) ----------
  requestImplicit(row, info, b, res, interactive) {
    const bounds = this.doc.bounds;
    const spec = info.spec;
    const rx = resolveRange(spec, 'x', bounds), ry = resolveRange(spec, 'y', bounds), rz = resolveRange(spec, 'z', bounds);
    let N = RES.imp[res];
    if (interactive) N = Math.max(24, Math.round(N * 0.62));
    const job = {
      id: ++this.jobId, rowId: row.id, code: spec.code, P: { ...this.P },
      box: [rx[0], rx[1], ry[0], ry[1], rz[0], rz[1]], n: [N, N, N], t0: performance.now(), geomKey: b.geomKey,
    };
    this.statusFor(row.id).busy = true;
    if (!this.worker) {
      // synchronous fallback
      try {
        const out = runImplicit(job);
        this.finishImplicit(job, out);
      } catch (e) {
        this.statusFor(row.id).level = 'error';
        this.statusFor(row.id).msg = 'Implicit surface failed: ' + e.message;
      }
      return;
    }
    this.pending.set(row.id, job);
    this.pump();
  }

  pump() {
    if (this.inflight || !this.worker) return;
    const first = this.pending.entries().next();
    if (first.done) return;
    const [rowId, job] = first.value;
    this.pending.delete(rowId);
    this.inflight = job;
    this.worker.postMessage(job);
  }

  onWorker(msg) {
    const job = this.inflight;
    this.inflight = null;
    if (job && job.id === msg.id) {
      if (msg.ok) this.finishImplicit(job, msg);
      else {
        const st = this.statusFor(job.rowId);
        st.busy = false; st.level = 'error'; st.msg = 'Implicit surface failed: ' + msg.error;
        this.hooks.onInfos && this.hooks.onInfos(this.infos, this.status);
      }
    }
    this.pump();
  }

  finishImplicit(job, out) {
    const b = this.built.get(job.rowId);
    const st = this.statusFor(job.rowId);
    st.busy = false;
    if (!b || b.geomKey !== job.geomKey) return; // stale
    const row = this.doc.rows.find((r) => r.id === job.rowId);
    const info = this.infos.get(job.rowId);
    if (!row || !info) return;
    b.data = { positions: out.positions, normals: out.normals, index: out.index, uv: null, grid: null };
    st.ms = Math.round(performance.now() - job.t0);
    if (!out.index.length) { st.level = 'warn'; st.msg = 'No surface found inside the bounds (the function never crosses zero here).'; } else { st.level = ''; st.msg = ''; }
    this.makeObject(row, info, b, b.style || this.styleOf(row, info, null));
    this.S.needsRender = true;
  }

  // ---------- export helpers ----------
  exportMeshes() {
    const out = [];
    if (!this.doc) return out;
    for (const row of this.doc.rows) {
      const info = this.infos.get(row.id);
      const b = this.built.get(row.id);
      if (!info || !b || !b.data || !row.visible || !SURFACE_KINDS.has(info.kind) || !b.data.index) continue;
      out.push({ id: row.id, name: row.text, positions: b.data.positions, index: b.data.index });
    }
    return out;
  }

  dataExtent() {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    let any = false;
    const add = (x, y, z) => {
      if (!(Math.abs(x) < 1e5 && Math.abs(y) < 1e5 && Math.abs(z) < 1e5)) return;
      any = true;
      if (x < mn[0]) mn[0] = x; if (x > mx[0]) mx[0] = x;
      if (y < mn[1]) mn[1] = y; if (y > mx[1]) mx[1] = y;
      if (z < mn[2]) mn[2] = z; if (z > mx[2]) mx[2] = z;
    };
    this.built.forEach((b) => {
      const d = b.data;
      if (!d) return;
      if (d.pts) d.pts.forEach((p) => add(p[0], p[1], p[2]));
      else if (d.index && d.positions) {
        const P = d.positions, I = d.index;
        for (let i = 0; i < I.length; i += 3) add(P[I[i] * 3], P[I[i] * 3 + 1], P[I[i] * 3 + 2]);
      } else if (d.positions && d.ok) {
        for (let i = 0; i <= d.n; i++) if (d.ok[i]) add(d.positions[i * 3], d.positions[i * 3 + 1], d.positions[i * 3 + 2]);
      }
    });
    return any ? { min: mn, max: mx } : null;
  }

  dispose() {
    clearTimeout(this.timer);
    if (this.worker) this.worker.terminate();
  }
}

function polyData(pts, bounds) {
  const n = pts.length - 1;
  const pos = new Float32Array(pts.length * 3), ts = new Float32Array(pts.length), ok = new Uint8Array(pts.length).fill(1);
  pts.forEach((p, i) => { pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; ts[i] = i; });
  const d = finishCurve(pos, ts, ok, bounds);
  d.seg.fill(1);
  return d;
}

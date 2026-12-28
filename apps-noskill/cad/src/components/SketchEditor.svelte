<script>
  import { onMount, untrack } from 'svelte';
  import { app } from '../lib/app.svelte.js';
  import { byId, arcInfo, sampleSpline, arcPoints, distPtSeg, TAU } from '../lib/sketchgeom.js';
  import { evalExpr } from '../lib/expr.js';
  import { isDim } from '../lib/model.js';
  import * as OPS from '../lib/sketchops.js';

  let wrap, cv, ctx;
  let size = $state.raw({ w: 800, h: 600 });
  let mouse = $state({ x: 0, y: 0, sx: 0, sy: 0 });
  let draft = null; // tool state
  let hoverId = null;
  let panning = null;
  let dragging = null;
  let boxSel = null;
  let spaceDown = false;
  let snap = null;
  let labelRects = [];
  let glyphRects = [];
  let dimEdit = $state(null); // {x,y,value,c|null, draft}
  let dimDraft = null;
  let hint = $state('');
  let inputEl = $state();

  const sk = () => app.sketch;
  const view = () => app.sketchView;
  const W2S = (x, y) => { const v = view(); return [size.w / 2 + (x - v.cx) * v.scale, size.h / 2 - (y - v.cy) * v.scale]; };
  const S2W = (sx, sy) => { const v = view(); return [v.cx + (sx - size.w / 2) / v.scale, v.cy - (sy - size.h / 2) / v.scale]; };

  function gridStep() {
    const v = view();
    const target = 12 / v.scale;
    const p = Math.pow(10, Math.floor(Math.log10(target)));
    for (const m of [1, 2, 5, 10]) if (p * m >= target) return p * m;
    return p * 10;
  }

  // ---------- geometry helpers ----------
  function curvesOf(s) {
    const m = byId(s);
    const out = [];
    for (const e of s.entities) {
      if (e.ref && e.id !== 'AX' && e.id !== 'AY') continue;
      if (e.type === 'line') { const a = m.get(e.a), b = m.get(e.b); if (a && b) out.push({ e, kind: 'line', a, b }); }
      else if (e.type === 'circle') { const c = m.get(e.c); if (c) out.push({ e, kind: 'circle', c, r: e.r }); }
      else if (e.type === 'arc') { if (m.get(e.c) && m.get(e.a) && m.get(e.b)) out.push({ e, kind: 'arc', ...arcInfo(m, e) }); }
      else if (e.type === 'spline') {
        const P = e.pts.map((i) => m.get(i)).filter(Boolean).map((p) => [p.x, p.y]);
        if (P.length >= 2) out.push({ e, kind: 'poly', pts: sampleSpline(P, !!e.closed), closed: !!e.closed });
      } else if (e.type === 'gear') {
        const c = m.get(e.c);
        if (c && e._poly) out.push({ e, kind: 'poly', pts: e._poly.map((p) => [p[0] + c.x, p[1] + c.y]), closed: true });
      }
    }
    return out;
  }

  function distToCurve(cu, x, y) {
    if (cu.kind === 'line') return distPtSeg(x, y, cu.a.x, cu.a.y, cu.b.x, cu.b.y);
    if (cu.kind === 'circle') return Math.abs(Math.hypot(x - cu.c.x, y - cu.c.y) - cu.r);
    if (cu.kind === 'arc') {
      let a = Math.atan2(y - cu.cy, x - cu.cx);
      while (a < cu.a0) a += TAU;
      if (a <= cu.a1) return Math.abs(Math.hypot(x - cu.cx, y - cu.cy) - cu.r);
      return Math.min(Math.hypot(x - (cu.cx + cu.r * Math.cos(cu.a0)), y - (cu.cy + cu.r * Math.sin(cu.a0))), Math.hypot(x - (cu.cx + cu.r * Math.cos(cu.a1)), y - (cu.cy + cu.r * Math.sin(cu.a1))));
    }
    let d = Infinity;
    const n = cu.pts.length;
    for (let i = 0; i < (cu.closed ? n : n - 1); i++) { const p = cu.pts[i], q = cu.pts[(i + 1) % n]; d = Math.min(d, distPtSeg(x, y, p[0], p[1], q[0], q[1])); }
    return d;
  }
  function footOnCurve(cu, x, y) {
    if (cu.kind === 'line') {
      const dx = cu.b.x - cu.a.x, dy = cu.b.y - cu.a.y, l2 = dx * dx + dy * dy || 1;
      const t = ((x - cu.a.x) * dx + (y - cu.a.y) * dy) / l2;
      return [cu.a.x + dx * t, cu.a.y + dy * t];
    }
    if (cu.kind === 'circle' || cu.kind === 'arc') {
      const cx = cu.kind === 'circle' ? cu.c.x : cu.cx, cy = cu.kind === 'circle' ? cu.c.y : cu.cy;
      const d = Math.hypot(x - cx, y - cy) || 1e-9;
      return [cx + ((x - cx) / d) * cu.r, cy + ((y - cy) / d) * cu.r];
    }
    return [x, y];
  }

  function hit(mx, my, { points = true, curves = true, exclude = [] } = {}) {
    const s = sk();
    if (!s) return null;
    const v = view();
    const [wx, wy] = S2W(mx, my);
    const tolP = 10 / v.scale, tolC = 7 / v.scale;
    if (points) {
      let best = null, bd = tolP;
      for (const e of s.entities) {
        if (e.type !== 'point' || exclude.includes(e.id)) continue;
        if (e.ref && e.id !== 'O') continue;
        const d = Math.hypot(e.x - wx, e.y - wy);
        if (d < bd) { bd = d; best = e; }
      }
      if (best) return { kind: 'point', id: best.id, e: best };
    }
    if (curves) {
      let best = null, bd = tolC;
      for (const cu of curvesOf(s)) {
        if (exclude.includes(cu.e.id)) continue;
        const d = distToCurve(cu, wx, wy) + (cu.e.ref ? 4 / v.scale : 0);
        if (d < bd) { bd = d; best = cu; }
      }
      if (best) return { kind: 'curve', id: best.e.id, e: best.e, cu: best };
    }
    return null;
  }

  function snapPoint(mx, my, opts = {}) {
    const { exclude = [], allowCurve = true } = opts;
    const [wx, wy] = S2W(mx, my);
    const h = hit(mx, my, { points: true, curves: allowCurve, exclude });
    if (h && h.kind === 'point') return { x: h.e.x, y: h.e.y, pt: h.id, kind: 'point' };
    if (h && h.kind === 'curve' && h.e.type !== 'spline' && h.e.type !== 'gear') {
      const [fx, fy] = footOnCurve(h.cu, wx, wy);
      return { x: fx, y: fy, curve: h.id, kind: 'curve' };
    }
    if (app.snapOn) {
      const g = gridStep();
      return { x: Math.round(wx / g) * g, y: Math.round(wy / g) * g, kind: 'grid' };
    }
    return { x: wx, y: wy, kind: 'free' };
  }

  // ---------- committing geometry ----------
  function finalizePoint(s, sp, extraCons) {
    // returns point id for a snap result, creating a point (and pointOn constraint) if needed
    if (sp.pt) return sp.pt;
    const id = OPS.addPoint(s, sp.x, sp.y);
    if (sp.curve) extraCons.push(['pointOn', [id, sp.curve]]);
    return id;
  }

  function commitTool(fn, msg) {
    app.sketchApply((s) => fn(s));
    if (msg) hint = msg;
  }

  // ---------- drawing ----------
  const COL = { line: '#e8f1fb', fixed: '#7ddc96', free: '#e8f1fb', constr: '#8a9bab', sel: '#ff9f1c', hover: '#ffe066', dim: '#ffb74d', bad: '#ff5c5c', pt: '#bcd3e8' };
  function fmt(v) { return Math.abs(v) < 1e-9 ? '0' : (Math.round(v * 1000) / 1000).toString(); }

  function dimGeom(s, c, m) {
    const g = { lines: [], label: null, arrows: [], text: '' };
    const P = (id) => m.get(id);
    const val = c.value ?? 0;
    const off = c.off;
    const arrow = (x, y, dx, dy) => g.arrows.push([x, y, dx, dy]);
    if (c.type === 'distance' || c.type === 'hdist' || c.type === 'vdist') {
      let a, b;
      if (c.refs.length === 1) { const l = P(c.refs[0]); a = P(l?.a); b = P(l?.b); }
      else if (P(c.refs[1])?.type === 'line') {
        const p = P(c.refs[0]), l = P(c.refs[1]); const la = P(l.a), lb = P(l.b);
        const dx = lb.x - la.x, dy = lb.y - la.y, t = ((p.x - la.x) * dx + (p.y - la.y) * dy) / (dx * dx + dy * dy || 1);
        a = p; b = { x: la.x + dx * t, y: la.y + dy * t };
      } else { a = P(c.refs[0]); b = P(c.refs[1]); }
      if (!a || !b) return null;
      if (c.type === 'hdist') {
        const ly = Math.max(a.y, b.y) + (off ?? 10 / view().scale);
        g.lines.push([a.x, a.y, a.x, ly], [b.x, b.y, b.x, ly], [a.x, ly, b.x, ly]);
        const dir = Math.sign(b.x - a.x) || 1;
        arrow(a.x, ly, dir, 0); arrow(b.x, ly, -dir, 0);
        g.label = [(a.x + b.x) / 2, ly];
      } else if (c.type === 'vdist') {
        const lx = Math.max(a.x, b.x) + (off ?? 10 / view().scale);
        g.lines.push([a.x, a.y, lx, a.y], [b.x, b.y, lx, b.y], [lx, a.y, lx, b.y]);
        const dir = Math.sign(b.y - a.y) || 1;
        arrow(lx, a.y, 0, dir); arrow(lx, b.y, 0, -dir);
        g.label = [lx, (a.y + b.y) / 2];
      } else {
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-9;
        const ux = dx / d, uy = dy / d, nx = -uy, ny = ux;
        const o = off ?? 10 / view().scale;
        const a2 = [a.x + nx * o, a.y + ny * o], b2 = [b.x + nx * o, b.y + ny * o];
        g.lines.push([a.x, a.y, a2[0], a2[1]], [b.x, b.y, b2[0], b2[1]], [a2[0], a2[1], b2[0], b2[1]]);
        arrow(a2[0], a2[1], ux, uy); arrow(b2[0], b2[1], -ux, -uy);
        g.label = [(a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2];
      }
      g.text = fmt(val);
    } else if (c.type === 'radius' || c.type === 'diameter') {
      const e = P(c.refs[0]);
      if (!e) return null;
      let cx, cy, r;
      if (e.type === 'circle') { const cc = P(e.c); cx = cc.x; cy = cc.y; r = e.r; }
      else { const ai = arcInfo(m, e); cx = ai.cx; cy = ai.cy; r = ai.r; }
      const ang = off ?? 0.8;
      const ux = Math.cos(ang), uy = Math.sin(ang);
      const qx = cx + ux * r, qy = cy + uy * r;
      if (c.type === 'radius') {
        g.lines.push([cx, cy, qx, qy]);
        arrow(qx, qy, -ux, -uy);
      } else {
        g.lines.push([cx - ux * r, cy - uy * r, qx, qy]);
        arrow(qx, qy, -ux, -uy); arrow(cx - ux * r, cy - uy * r, ux, uy);
      }
      const ext = 14 / view().scale;
      g.lines.push([qx, qy, qx + ux * ext, qy + uy * ext]);
      g.label = [qx + ux * (ext + 6 / view().scale), qy + uy * (ext + 6 / view().scale)];
      g.text = (c.type === 'radius' ? 'R' : '⌀') + fmt(val);
    } else if (c.type === 'angle') {
      const l1 = P(c.refs[0]), l2 = P(c.refs[1]);
      const a1 = P(l1?.a), b1 = P(l1?.b), a2 = P(l2?.a), b2 = P(l2?.b);
      if (!a1 || !b1 || !a2 || !b2) return null;
      const d1 = [b1.x - a1.x, b1.y - a1.y], d2 = [b2.x - a2.x, b2.y - a2.y];
      const den = d1[0] * d2[1] - d1[1] * d2[0];
      let vx, vy;
      if (Math.abs(den) < 1e-9) { vx = a2.x; vy = a2.y; }
      else { const t = ((a2.x - a1.x) * d2[1] - (a2.y - a1.y) * d2[0]) / den; vx = a1.x + d1[0] * t; vy = a1.y + d1[1] * t; }
      const t1 = Math.atan2(d1[1], d1[0]);
      let t2 = Math.atan2(d2[1], d2[0]);
      const rad = off ?? 30 / view().scale;
      let sweep = t2 - t1; while (sweep > Math.PI) sweep -= TAU; while (sweep < -Math.PI) sweep += TAU;
      g.arc = [vx, vy, rad, t1, t1 + sweep];
      g.lines.push([vx, vy, vx + Math.cos(t1) * rad * 1.2, vy + Math.sin(t1) * rad * 1.2], [vx, vy, vx + Math.cos(t1 + sweep) * rad * 1.2, vy + Math.sin(t1 + sweep) * rad * 1.2]);
      const mid = t1 + sweep / 2;
      g.label = [vx + Math.cos(mid) * rad, vy + Math.sin(mid) * rad];
      g.text = fmt(val) + '°';
    } else return null;
    return g;
  }

  function constraintGlyph(t) {
    return { horizontal: 'H', vertical: 'V', parallel: '∥', perpendicular: '⊥', equal: '=', tangent: 'T', coincident: '●', pointOn: '⊙', collinear: '∕∕', symmetric: '⇋', midpoint: 'M', concentric: '◎', fixed: '⚓' }[t] || '?';
  }

  function anchorOf(s, m, c) {
    const first = m.get(c.refs[0]);
    if (!first) return null;
    const at = (e) => {
      if (e.type === 'point') return [e.x, e.y];
      if (e.type === 'line') { const a = m.get(e.a), b = m.get(e.b); return [(a.x + b.x) / 2, (a.y + b.y) / 2]; }
      if (e.type === 'circle') { const cc = m.get(e.c); return [cc.x + e.r * 0.7071, cc.y + e.r * 0.7071]; }
      if (e.type === 'arc') { const ai = arcInfo(m, e); const am = (ai.a0 + ai.a1) / 2; return [ai.cx + ai.r * Math.cos(am), ai.cy + ai.r * Math.sin(am)]; }
      return null;
    };
    if (c.type === 'tangent' || c.type === 'perpendicular' || c.type === 'parallel' || c.type === 'equal') {
      const p = at(first), q = m.get(c.refs[1]) ? at(m.get(c.refs[1])) : null;
      if (p && q && c.type !== 'tangent') return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      return p;
    }
    return at(first);
  }

  function draw() {
    if (!ctx) return;
    const s = sk();
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    if (!s) return;
    const v = view();
    const m = byId(s);
    labelRects = []; glyphRects = [];
    // grid
    const g = gridStep();
    const [x0, y0] = S2W(0, size.h), [x1, y1] = S2W(size.w, 0);
    ctx.lineWidth = 1;
    for (let k = Math.floor(x0 / g); k <= Math.ceil(x1 / g); k++) {
      const major = k % 5 === 0;
      ctx.strokeStyle = major ? 'rgba(140,175,205,0.22)' : 'rgba(140,175,205,0.09)';
      const [sx] = W2S(k * g, 0);
      ctx.beginPath(); ctx.moveTo(Math.round(sx) + 0.5, 0); ctx.lineTo(Math.round(sx) + 0.5, size.h); ctx.stroke();
    }
    for (let k = Math.floor(y0 / g); k <= Math.ceil(y1 / g); k++) {
      const major = k % 5 === 0;
      ctx.strokeStyle = major ? 'rgba(140,175,205,0.22)' : 'rgba(140,175,205,0.09)';
      const [, sy] = W2S(0, k * g);
      ctx.beginPath(); ctx.moveTo(0, Math.round(sy) + 0.5); ctx.lineTo(size.w, Math.round(sy) + 0.5); ctx.stroke();
    }
    // axes
    const [ox, oy] = W2S(0, 0);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(229,72,77,0.8)'; ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(size.w, oy); ctx.stroke();
    ctx.strokeStyle = 'rgba(70,195,107,0.8)'; ctx.beginPath(); ctx.moveTo(ox, 0); ctx.lineTo(ox, size.h); ctx.stroke();
    // reference outline from model
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(160,200,255,0.55)';
    ctx.fillStyle = 'rgba(120,170,230,0.10)';
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    for (const poly of app.sketchRef) {
      poly.forEach((p, i) => { const [sx, sy] = W2S(p[0], p[1]); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); });
      ctx.closePath();
    }
    ctx.fill('evenodd'); ctx.stroke();
    ctx.setLineDash([]);
    // profile fill
    const info = app.sketchInfo(s.id);
    if (info) {
      ctx.fillStyle = 'rgba(79,195,247,0.13)';
      ctx.beginPath();
      for (const r of info.regions) for (const ring of [r.outer, ...r.holes]) {
        ring.forEach((p, i) => { const [sx, sy] = W2S(p[0], p[1]); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); });
        ctx.closePath();
      }
      ctx.fill('evenodd');
    }
    // curves
    const free = new Set((app.solveInfo?.free) || []);
    const bad = new Set(app.solveInfo?.conflicts || []);
    const badEnt = new Set();
    for (const c of s.constraints) if (bad.has(c.id)) c.refs.forEach((r) => badEnt.add(r));
    const selSet = new Set(app.sketchSel);
    const entColor = (e) => {
      if (selSet.has(e.id)) return COL.sel;
      if (hoverId === e.id) return COL.hover;
      if (badEnt.has(e.id)) return COL.bad;
      if (e.construction) return COL.constr;
      const pids = OPS.pointsOf(e);
      const constrained = pids.length && pids.every((i) => !free.has(i)) && (e.type !== 'circle' || !free.has(e.id));
      return constrained ? COL.fixed : COL.free;
    };
    for (const cu of curvesOf(s)) {
      const e = cu.e;
      ctx.lineWidth = selSet.has(e.id) ? 3 : e.ref ? 1 : 2;
      ctx.strokeStyle = e.ref ? 'rgba(0,0,0,0)' : entColor(e);
      ctx.setLineDash(e.construction ? [6, 4] : []);
      ctx.beginPath();
      if (cu.kind === 'line') { const a = W2S(cu.a.x, cu.a.y), b = W2S(cu.b.x, cu.b.y); ctx.moveTo(...a); ctx.lineTo(...b); }
      else if (cu.kind === 'circle') { const [sx, sy] = W2S(cu.c.x, cu.c.y); ctx.arc(sx, sy, cu.r * v.scale, 0, TAU); }
      else if (cu.kind === 'arc') { const [sx, sy] = W2S(cu.cx, cu.cy); ctx.arc(sx, sy, cu.r * v.scale, -cu.a1, -cu.a0); }
      else { cu.pts.forEach((p, i) => { const [sx, sy] = W2S(p[0], p[1]); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); }); if (cu.closed) ctx.closePath(); }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // spline control polygon when selected
    for (const e of s.entities) if (e.type === 'spline' && selSet.has(e.id)) {
      ctx.strokeStyle = 'rgba(255,159,28,0.5)'; ctx.setLineDash([3, 3]); ctx.beginPath();
      e.pts.forEach((id, i) => { const p = m.get(id); if (!p) return; const [sx, sy] = W2S(p.x, p.y); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); });
      ctx.stroke(); ctx.setLineDash([]);
    }
    // points
    for (const e of s.entities) {
      if (e.type !== 'point' || (e.ref && e.id !== 'O')) continue;
      const [sx, sy] = W2S(e.x, e.y);
      const col = selSet.has(e.id) ? COL.sel : hoverId === e.id ? COL.hover : e.id === 'O' ? '#ff6b6b' : free.has(e.id) ? COL.pt : COL.fixed;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(sx, sy, selSet.has(e.id) || hoverId === e.id ? 4.5 : 3.2, 0, TAU); ctx.fill();
      if (e.fixed && e.id !== 'O') { ctx.strokeStyle = '#7ddc96'; ctx.lineWidth = 1.5; ctx.strokeRect(sx - 5, sy - 5, 10, 10); }
    }
    // dimensions
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    const scope = app.scope;
    for (const c of s.constraints) {
      if (!isDim(c)) continue;
      const gm = dimGeom(s, c, m);
      if (!gm) continue;
      const selected = selSet.has(c.id), isbad = bad.has(c.id);
      const col = isbad ? COL.bad : selected ? COL.sel : COL.dim;
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1;
      for (const l of gm.lines) { const a = W2S(l[0], l[1]), b = W2S(l[2], l[3]); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
      if (gm.arc) { const [cx, cy] = W2S(gm.arc[0], gm.arc[1]); ctx.beginPath(); ctx.arc(cx, cy, gm.arc[2] * v.scale, -gm.arc[4], -gm.arc[3], gm.arc[4] < gm.arc[3]); ctx.stroke(); }
      for (const a of gm.arrows) {
        const [sx, sy] = W2S(a[0], a[1]);
        const dx = a[2], dy = -a[3];
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + dx * 9 - dy * 3.5, sy + dy * 9 + dx * 3.5); ctx.lineTo(sx + dx * 9 + dy * 3.5, sy + dy * 9 - dx * 3.5); ctx.closePath(); ctx.fill();
      }
      let text = gm.text;
      if (c.expr && !/^[-+]?\d*\.?\d+$/.test(c.expr.trim()) && c.expr.length <= 14) text = `${text}  (${c.expr})`;
      const [lx, ly] = W2S(gm.label[0], gm.label[1]);
      const tw = ctx.measureText(text).width + 10;
      ctx.fillStyle = 'rgba(15,26,36,0.92)';
      ctx.fillRect(lx - tw / 2, ly - 10, tw, 20);
      ctx.strokeStyle = col; ctx.strokeRect(lx - tw / 2 + 0.5, ly - 10 + 0.5, tw, 20);
      ctx.fillStyle = col; ctx.fillText(text, lx, ly);
      labelRects.push({ id: c.id, x: lx - tw / 2, y: ly - 10, w: tw, h: 20 });
    }
    // dimension draft preview
    if (dimDraft && dimDraft.preview) {
      const gm = dimGeom(s, dimDraft.preview, m);
      if (gm) {
        ctx.strokeStyle = COL.hover; ctx.fillStyle = COL.hover; ctx.lineWidth = 1;
        for (const l of gm.lines) { const a = W2S(l[0], l[1]), b = W2S(l[2], l[3]); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
        const [lx, ly] = W2S(gm.label[0], gm.label[1]);
        ctx.fillText(gm.text, lx, ly);
      }
    }
    // constraint glyphs
    if (app.showConstraints) {
      const used = new Map();
      ctx.font = '700 11px system-ui, sans-serif';
      for (const c of s.constraints) {
        if (isDim(c)) continue;
        const an = anchorOf(s, m, c);
        if (!an) continue;
        const key = Math.round(an[0] * 10) + ',' + Math.round(an[1] * 10);
        const k = used.get(key) || 0;
        used.set(key, k + 1);
        const [sx, sy] = W2S(an[0], an[1]);
        const gx = sx + 10 + k * 17, gy = sy - 12;
        const isbad = bad.has(c.id), sel = selSet.has(c.id);
        ctx.fillStyle = isbad ? 'rgba(120,20,20,0.9)' : sel ? 'rgba(255,159,28,0.95)' : 'rgba(16,36,52,0.88)';
        ctx.strokeStyle = isbad ? COL.bad : sel ? '#fff' : 'rgba(125,220,150,0.8)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(gx - 8, gy - 8, 16, 16, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = sel ? '#201000' : isbad ? '#ffd0d0' : '#a8f0bd';
        ctx.fillText(constraintGlyph(c.type), gx, gy + 0.5);
        glyphRects.push({ id: c.id, x: gx - 8, y: gy - 8, w: 16, h: 16 });
      }
    }
    // tool previews
    drawPreview(s, m);
    // snap marker
    if (snap && app.sketchTool !== 'select') {
      const [sx, sy] = W2S(snap.x, snap.y);
      ctx.strokeStyle = snap.kind === 'point' ? '#7dff9a' : snap.kind === 'curve' ? '#ffd84d' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      if (snap.kind === 'point') ctx.strokeRect(sx - 6, sy - 6, 12, 12);
      else if (snap.kind === 'curve') { ctx.beginPath(); ctx.moveTo(sx - 6, sy); ctx.lineTo(sx + 6, sy); ctx.moveTo(sx, sy - 6); ctx.lineTo(sx, sy + 6); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(sx, sy, 3, 0, TAU); ctx.stroke(); }
    }
    if (boxSel) {
      ctx.strokeStyle = 'rgba(255,159,28,0.9)'; ctx.fillStyle = 'rgba(255,159,28,0.1)'; ctx.lineWidth = 1;
      const x = Math.min(boxSel.x0, boxSel.x1), y = Math.min(boxSel.y0, boxSel.y1), w = Math.abs(boxSel.x1 - boxSel.x0), h = Math.abs(boxSel.y1 - boxSel.y0);
      ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
    }
    // live readout
    if (snap) {
      ctx.font = '12px ui-monospace, monospace'; ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(207,227,243,0.9)';
      ctx.fillText(`x ${fmt(snap.x)}  y ${fmt(snap.y)}`, 12, size.h - 14);
    }
  }

  function drawPreview(s, m) {
    const t = app.sketchTool;
    if (!draft || !snap) return;
    ctx.strokeStyle = 'rgba(255,224,102,0.95)'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 3]);
    const S = (x, y) => W2S(x, y);
    const [mx, my] = S(snap.x, snap.y);
    ctx.beginPath();
    const labelTxt = [];
    if (t === 'line' && draft.start) {
      const [ax, ay] = S(draft.start.x, draft.start.y);
      ctx.moveTo(ax, ay); ctx.lineTo(mx, my);
      labelTxt.push(`L ${fmt(Math.hypot(snap.x - draft.start.x, snap.y - draft.start.y))}  ∠ ${fmt((Math.atan2(snap.y - draft.start.y, snap.x - draft.start.x) * 180) / Math.PI)}°`);
    } else if ((t === 'rect' || t === 'rrect') && draft.start) {
      const [ax, ay] = S(draft.start.x, draft.start.y);
      ctx.rect(ax, ay, mx - ax, my - ay);
      labelTxt.push(`${fmt(Math.abs(snap.x - draft.start.x))} × ${fmt(Math.abs(snap.y - draft.start.y))}`);
    } else if (t === 'rectc' && draft.start) {
      const dx = snap.x - draft.start.x, dy = snap.y - draft.start.y;
      const [ax, ay] = S(draft.start.x - dx, draft.start.y - dy), [bx, by] = S(draft.start.x + dx, draft.start.y + dy);
      ctx.rect(ax, ay, bx - ax, by - ay);
      labelTxt.push(`${fmt(Math.abs(dx) * 2)} × ${fmt(Math.abs(dy) * 2)}`);
    } else if ((t === 'circle' || t === 'polygon') && draft.start) {
      const r = Math.hypot(snap.x - draft.start.x, snap.y - draft.start.y);
      const [cx, cy] = S(draft.start.x, draft.start.y);
      if (t === 'circle') ctx.arc(cx, cy, r * view().scale, 0, TAU);
      else {
        const n = app.polySides, a0 = Math.atan2(snap.y - draft.start.y, snap.x - draft.start.x);
        for (let i = 0; i <= n; i++) { const [px, py] = S(draft.start.x + r * Math.cos(a0 + (TAU * i) / n), draft.start.y + r * Math.sin(a0 + (TAU * i) / n)); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      }
      ctx.moveTo(cx, cy); ctx.lineTo(mx, my);
      labelTxt.push(`R ${fmt(r)}  ⌀ ${fmt(2 * r)}`);
    } else if (t === 'slot' && draft.start) {
      const [ax, ay] = S(draft.start.x, draft.start.y);
      if (!draft.end) { ctx.moveTo(ax, ay); ctx.lineTo(mx, my); }
      else {
        const [bx, by] = S(draft.end.x, draft.end.y);
        const r = distPtSeg(snap.x, snap.y, draft.start.x, draft.start.y, draft.end.x, draft.end.y);
        ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
        ctx.moveTo(ax + r * view().scale, ay); ctx.arc(ax, ay, r * view().scale, 0, TAU);
        ctx.moveTo(bx + r * view().scale, by); ctx.arc(bx, by, r * view().scale, 0, TAU);
        labelTxt.push(`width ${fmt(2 * r)}`);
      }
    } else if (t === 'arc' && draft.start) {
      const [ax, ay] = S(draft.start.x, draft.start.y);
      if (!draft.end) { ctx.moveTo(ax, ay); ctx.lineTo(mx, my); }
      else {
        const c = OPS.circum([draft.start.x, draft.start.y], [snap.x, snap.y], [draft.end.x, draft.end.y]);
        if (c) {
          const ccw = ((draft.end.x - draft.start.x) * (snap.y - draft.start.y) - (draft.end.y - draft.start.y) * (snap.x - draft.start.x)) < 0; // mid on right of start->end => arc goes CW from start
          const a0 = Math.atan2(draft.start.y - c.cy, draft.start.x - c.cx), a1 = Math.atan2(draft.end.y - c.cy, draft.end.x - c.cx);
          const [cx, cy] = S(c.cx, c.cy);
          ctx.arc(cx, cy, c.r * view().scale, -a0, -a1, !ccw);
          labelTxt.push(`R ${fmt(c.r)}`);
        }
      }
    } else if (t === 'spline' && draft.pts?.length) {
      const P = draft.pts.map((p) => [p.x, p.y]).concat([[snap.x, snap.y]]);
      const pts = P.length >= 3 ? sampleSpline(P, false) : P;
      pts.forEach((p, i) => { const [sx, sy] = S(p[0], p[1]); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); });
    }
    ctx.stroke();
    ctx.setLineDash([]);
    if (labelTxt.length) {
      ctx.font = '12px ui-monospace, monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffe066';
      ctx.fillText(labelTxt[0], mx + 12, my - 12);
    }
  }

  // ---------- redraw scheduling ----------
  let raf = 0;
  function redraw() { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); }

  function resize() {
    if (!wrap || !cv) return;
    const r = wrap.getBoundingClientRect();
    size = { w: Math.max(50, Math.floor(r.width)), h: Math.max(50, Math.floor(r.height)) };
    const dpr = window.devicePixelRatio || 1;
    cv.width = size.w * dpr; cv.height = size.h * dpr;
    cv.style.width = size.w + 'px'; cv.style.height = size.h + 'px';
    const v = app.sketchView;
    if (v.w !== size.w || v.h !== size.h) app.sketchView = { ...v, w: size.w, h: size.h };
    redraw();
  }

  onMount(() => {
    ctx = cv.getContext('2d');
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();
    fitSketch();
    return () => { ro.disconnect(); cancelAnimationFrame(raf); };
  });

  function fitSketch() {
    const s = sk();
    if (!s) return;
    let mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9;
    for (const e of s.entities) if (e.type === 'point' && !e.ref) { mnx = Math.min(mnx, e.x); mxx = Math.max(mxx, e.x); mny = Math.min(mny, e.y); mxy = Math.max(mxy, e.y); }
    for (const e of s.entities) if (e.type === 'circle') { const c = byId(s).get(e.c); if (c) { mnx = Math.min(mnx, c.x - e.r); mxx = Math.max(mxx, c.x + e.r); mny = Math.min(mny, c.y - e.r); mxy = Math.max(mxy, c.y + e.r); } }
    for (const poly of app.sketchRef) for (const p of poly) { mnx = Math.min(mnx, p[0]); mxx = Math.max(mxx, p[0]); mny = Math.min(mny, p[1]); mxy = Math.max(mxy, p[1]); }
    if (mnx > mxx) { mnx = -50; mxx = 50; mny = -35; mxy = 35; }
    const w = Math.max(mxx - mnx, 20), h = Math.max(mxy - mny, 20);
    const scale = Math.min(size.w / (w * 1.5), size.h / (h * 1.5));
    app.sketchView = { cx: (mnx + mxx) / 2, cy: (mny + mxy) / 2, scale, w: size.w, h: size.h };
  }

  let lastSketchId = null;
  $effect(() => {
    const id = app.sketchId;
    if (id !== lastSketchId) { lastSketchId = id; untrack(() => { draft = null; dimDraft = null; dimEdit = null; setTimeout(fitSketch, 30); }); }
  });
  $effect(() => {
    app.rev; app.resultRev; app.sketchView; app.sketchSel; app.showConstraints; app.sketchTool; app.solveInfo;
    redraw();
  });
  $effect(() => {
    const t = app.sketchTool;
    untrack(() => {
      draft = null; dimDraft = null; dimEdit = null;
      hint = toolHint(t);
      if (t === 'fit') { app.sketchTool = 'select'; fitSketch(); }
    });
  });

  function toolHint(t) {
    return ({
      select: 'Click to select (Shift = add), drag points/curves to move them, double-click a dimension to edit. Del removes.',
      line: 'Click start point, then each next point. Double-click / right-click / Esc to finish. Snaps to points, curves and grid.',
      rect: 'Click one corner, then the opposite corner.',
      rectc: 'Click the centre, then a corner.',
      rrect: 'Click one corner, then the opposite corner (rounded rectangle).',
      circle: 'Click the centre, then click a point on the circle.',
      arc: 'Click the start point, the end point, then a point on the arc.',
      spline: 'Click fit points. Enter / double-click / right-click to finish. Click the first point to close.',
      point: 'Click to place a point.',
      polygon: `Click the centre, then a vertex (${app.polySides} sides).`,
      slot: 'Click the two slot centres, then set the width.',
      dim: 'Click geometry to dimension: a line, a circle/arc, two points, or two lines (angle). Click to place, type a value or a parameter name.',
      fillet: 'Click a corner where two lines meet to round it (radius set in the toolbar).',
    })[t] || '';
  }

  // ---------- selection ----------
  function select(id, additive) {
    if (!id) { if (!additive) app.sketchSel = []; return; }
    const cur = app.sketchSel;
    if (additive) app.sketchSel = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    else app.sketchSel = [id];
  }

  // ---------- pointer handling ----------
  function pos(e) { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  function onPointerDown(e) {
    cv.setPointerCapture?.(e.pointerId);
    const [mx, my] = pos(e);
    if (e.button === 1 || e.button === 2 || spaceDown) {
      panning = { x: e.clientX, y: e.clientY, cx: view().cx, cy: view().cy, moved: 0, right: e.button === 2 };
      return;
    }
    if (e.button !== 0) return;
    if (dimEdit) return;
    const t = app.sketchTool;
    const s = sk();
    if (!s) return;
    if (t === 'select') return selectDown(e, mx, my);
    toolClick(t, mx, my, e);
  }

  function selectDown(e, mx, my) {
    const s = sk();
    // label / glyph hits
    for (const r of labelRects) if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) {
      select(r.id, e.shiftKey);
      dragging = { kind: 'label', id: r.id, moved: false, dbl: false };
      return;
    }
    for (const r of glyphRects) if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) { select(r.id, e.shiftKey); return; }
    const h = hit(mx, my);
    if (!h) {
      boxSel = { x0: mx, y0: my, x1: mx, y1: my, add: e.shiftKey };
      if (!e.shiftKey) app.sketchSel = [];
      return;
    }
    select(h.id, e.shiftKey);
    if (h.e.ref && h.id !== 'O') return;
    app.pushUndo();
    const [wx, wy] = S2W(mx, my);
    if (h.kind === 'point') dragging = { kind: 'point', id: h.id, moved: false };
    else dragging = { kind: 'curve', id: h.id, moved: false, last: [wx, wy], start: [wx, wy] };
    hint = 'Dragging… constraints are solved live.';
  }

  function toolClick(t, mx, my, e) {
    const s = sk();
    const sp = snapPoint(mx, my, { allowCurve: t !== 'dim' });
    snap = sp;
    if (t === 'point') {
      commitTool((s2) => { const cons = []; finalizePoint(s2, sp, cons); cons.forEach(([ty, r]) => OPS.addConstraint(s2, ty, r)); });
      return;
    }
    if (t === 'line') {
      if (!draft || !draft.start) { draft = { start: sp, first: sp, count: 0 }; hint = 'Click the next point (double-click or Esc to finish).'; redraw(); return; }
      if (Math.hypot(sp.x - draft.start.x, sp.y - draft.start.y) < 1e-6 && !(sp.pt && sp.pt !== draft.start.pt)) return;
      const st = draft.start;
      let endId = null, startId = null;
      commitTool((s2) => {
        const cons = [];
        startId = st.id || finalizePoint(s2, st, cons);
        endId = finalizePoint(s2, sp, cons);
        if (startId === endId) return;
        const lid = OPS.addLine(s2, startId, endId);
        cons.forEach(([ty, r]) => OPS.addConstraint(s2, ty, r));
        if (app.autoCon && !(st.curve && st.curve === sp.curve && (st.curve === 'AX' || st.curve === 'AY'))) {
          const a = s2.entities.find((x) => x.id === startId), b = s2.entities.find((x) => x.id === endId);
          const ang = Math.abs((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
          if (Math.min(ang, Math.abs(180 - ang)) < 2.5 && Math.abs(b.x - a.x) > 1e-6) OPS.addConstraint(s2, 'horizontal', [lid]);
          else if (Math.abs(ang - 90) < 2.5) OPS.addConstraint(s2, 'vertical', [lid]);
        }
      });
      const closed = draft.first && (sp.pt ? sp.pt === draft.first.id || sp.pt === draft.first.pt : false) && draft.count >= 1;
      if (closed || e?.detail === 2) { draft = null; hint = toolHint(t); }
      else { draft = { start: { x: sp.x, y: sp.y, id: endId }, first: draft.first.id ? draft.first : { ...draft.first, id: startId }, count: draft.count + 1 }; if (!draft.first.id) draft.first.id = startId; }
      return;
    }
    if (t === 'rect' || t === 'rectc' || t === 'rrect') {
      if (!draft) { draft = { start: sp }; return; }
      const a = draft.start;
      let x0 = a.x, y0 = a.y, x1 = sp.x, y1 = sp.y;
      if (t === 'rectc') { x0 = a.x - (sp.x - a.x); y0 = a.y - (sp.y - a.y); }
      if (Math.abs(x1 - x0) < 1e-6 || Math.abs(y1 - y0) < 1e-6) return;
      commitTool((s2) => {
        if (t === 'rrect') OPS.addRoundRect(s2, x0, y0, x1, y1, Math.min(app.cornerR, Math.min(Math.abs(x1 - x0), Math.abs(y1 - y0)) / 2.5));
        else {
          const r = OPS.addRect(s2, x0, y0, x1, y1);
          const origin = s2.entities.find((x) => x.id === 'O');
          // join to snapped existing points via coincident
          const corners = t === 'rectc' ? [] : [[a, r.p[0]], [sp, r.p[2]]];
          for (const [src, id] of corners) if (src.pt && src.pt !== id) OPS.addConstraint(s2, 'coincident', [src.pt, id]);
          void origin;
        }
      });
      draft = null;
      hint = toolHint(t);
      return;
    }
    if (t === 'circle' || t === 'polygon') {
      if (!draft) { draft = { start: sp }; return; }
      const a = draft.start;
      const r = Math.hypot(sp.x - a.x, sp.y - a.y);
      if (r < 1e-6) return;
      commitTool((s2) => {
        const cons = [];
        const cid = a.pt || finalizePoint(s2, a, cons);
        if (t === 'circle') OPS.addCircle(s2, cid, r);
        else { const pg = OPS.addPolygon(s2, a.x, a.y, sp.x, sp.y, app.polySides); if (a.pt) OPS.addConstraint(s2, 'coincident', [a.pt, pg.center]); }
        cons.forEach(([ty, rr]) => OPS.addConstraint(s2, ty, rr));
      });
      draft = null;
      return;
    }
    if (t === 'slot') {
      if (!draft) { draft = { start: sp }; return; }
      if (!draft.end) { if (Math.hypot(sp.x - draft.start.x, sp.y - draft.start.y) < 1e-6) return; draft.end = sp; hint = 'Click to set the slot width.'; return; }
      const r = Math.max(distPtSeg(sp.x, sp.y, draft.start.x, draft.start.y, draft.end.x, draft.end.y), 0.1);
      const d = draft;
      commitTool((s2) => OPS.addSlot(s2, d.start.x, d.start.y, d.end.x, d.end.y, r));
      draft = null; hint = toolHint(t);
      return;
    }
    if (t === 'arc') {
      if (!draft) { draft = { start: sp }; return; }
      if (!draft.end) { draft.end = sp; hint = 'Click a point on the arc.'; return; }
      const A = draft.start, B = draft.end;
      const c = OPS.circum([A.x, A.y], [sp.x, sp.y], [B.x, B.y]);
      if (!c) { app.toast('Those three points are in a line.', 'info', 2500); draft = null; return; }
      const side = (B.x - A.x) * (sp.y - A.y) - (B.y - A.y) * (sp.x - A.x); // >0: mid is left of A->B => A->B goes clockwise around... pick CCW order
      const d = draft;
      commitTool((s2) => {
        const cons = [];
        const aId = finalizePoint(s2, d.start, cons), bId = finalizePoint(s2, d.end, cons);
        const cId = OPS.addPoint(s2, c.cx, c.cy);
        // CCW arc from a to b passes through mid iff mid is on the right of a->b
        if (side < 0) OPS.addArc(s2, cId, aId, bId); else OPS.addArc(s2, cId, bId, aId);
        cons.forEach(([ty, rr]) => OPS.addConstraint(s2, ty, rr));
      });
      draft = null; hint = toolHint(t);
      return;
    }
    if (t === 'spline') {
      if (!draft) draft = { pts: [] };
      const first = draft.pts[0];
      if (first && draft.pts.length >= 3 && Math.hypot(first.x - sp.x, first.y - sp.y) < 8 / view().scale) { finishSpline(true); return; }
      if (e?.detail === 2 && draft.pts.length >= 2) { finishSpline(false); return; }
      draft.pts.push(sp);
      return;
    }
    if (t === 'fillet') {
      const h = hit(mx, my, { curves: false });
      if (!h) { app.toast('Click on a corner point.', 'info', 2000); return; }
      let err = null;
      commitTool((s2) => { err = OPS.filletCorner(s2, h.id, app.filletR); });
      if (err) { app.toast(err, 'error'); app.undo(); }
      return;
    }
    if (t === 'dim') return dimClick(mx, my, sp);
  }

  function finishSpline(closed) {
    const d = draft;
    if (!d || d.pts.length < 2) { draft = null; return; }
    commitTool((s2) => {
      const cons = [];
      const ids = d.pts.map((p) => finalizePoint(s2, p, cons));
      OPS.addSpline(s2, ids, closed);
      cons.forEach(([ty, rr]) => OPS.addConstraint(s2, ty, rr));
    });
    draft = null; hint = toolHint('spline');
  }

  // ---------- dimension tool ----------
  function dimClick(mx, my, sp) {
    const s = sk();
    const m = byId(s);
    const [wx, wy] = S2W(mx, my);
    // existing label click -> edit
    for (const r of labelRects) if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) { openDimEdit(s.constraints.find((c) => c.id === r.id)); return; }
    if (dimDraft && dimDraft.stage === 'place') {
      // maybe second pick (line-line angle, point-line distance)
      const h = hit(mx, my);
      if (h && !h.e.ref && dimDraft.picks.length === 1) {
        const f = dimDraft.picks[0];
        if (f.type === 'line' && h.e.type === 'line' && h.id !== f.id) { dimDraft.picks.push(h.e); setKind(); dimDraft.stage = 'place'; return; }
        if (f.type === 'line' && h.e.type === 'point') { dimDraft.picks.push(h.e); setKind(); return; }
      }
      // place
      updatePreview(wx, wy);
      const pv = dimDraft.preview;
      dimDraft.stage = 'edit';
      const gm = dimGeom(s, pv, m);
      const [lx, ly] = W2S(gm.label[0], gm.label[1]);
      dimEdit = { x: lx, y: ly, value: fmt(pv.value ?? 0), c: null, draft: pv };
      queueFocus();
      return;
    }
    const h = hit(mx, my);
    if (!h) return;
    const e = h.e;
    if (e.ref && e.type === 'line') { app.toast('Axes cannot be dimensioned. Dimension from the origin point instead.', 'info', 2500); return; }
    if (!dimDraft) dimDraft = { picks: [], stage: 'pick' };
    const picks = dimDraft.picks;
    picks.push(e);
    if (picks.length === 1) {
      if (e.type === 'line' || e.type === 'circle' || e.type === 'arc') { setKind(); dimDraft.stage = 'place'; }
      else if (e.type !== 'point') { dimDraft = null; app.toast('Splines cannot be dimensioned; dimension their fit points instead.', 'info', 2500); }
      return;
    }
    // second pick (first was a point)
    const f = picks[0];
    if (f.type === 'point' && (e.type === 'point' || e.type === 'line')) { setKind(); dimDraft.stage = 'place'; }
    else { dimDraft = null; }
  }

  function setKind() {
    const p = dimDraft.picks;
    const mode = app.dimMode;
    let c = null;
    if (p.length === 1) {
      const e = p[0];
      if (e.type === 'line') c = { type: mode === 'h' ? 'hdist' : mode === 'v' ? 'vdist' : 'distance', refs: mode === 'h' || mode === 'v' ? [e.a, e.b] : [e.id] };
      else if (e.type === 'circle') c = { type: mode === 'r' ? 'radius' : 'diameter', refs: [e.id] };
      else if (e.type === 'arc') c = { type: mode === 'd' ? 'diameter' : 'radius', refs: [e.id] };
    } else if (p.length === 2) {
      if (p[0].type === 'point' && p[1].type === 'point') c = { type: 'distance', refs: [p[0].id, p[1].id], auto: mode === 'auto' };
      else if (p[0].type === 'line' && p[1].type === 'line') c = { type: 'angle', refs: [p[0].id, p[1].id] };
      else { const pt = p.find((x) => x.type === 'point'), ln = p.find((x) => x.type === 'line'); if (pt && ln) c = { type: 'distance', refs: [pt.id, ln.id] }; }
    }
    if (c) {
      if (p.length === 2 && p[0].type === 'point' && p[1].type === 'point' && (mode === 'h' || mode === 'v')) c.type = mode === 'h' ? 'hdist' : 'vdist';
      dimDraft.base = c;
      dimDraft.preview = { id: '_preview', ...c };
      measureDim(dimDraft.preview);
    }
  }

  function measureDim(c) {
    const s = sk();
    const m = byId(s);
    const P = (id) => m.get(id);
    if (c.type === 'distance') {
      if (c.refs.length === 1) { const l = P(c.refs[0]); const a = P(l.a), b = P(l.b); c.value = Math.hypot(b.x - a.x, b.y - a.y); }
      else if (P(c.refs[1]).type === 'line') {
        const p = P(c.refs[0]), l = P(c.refs[1]), a = P(l.a), b = P(l.b);
        c.value = Math.abs(((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / (Math.hypot(b.x - a.x, b.y - a.y) || 1));
      } else { const a = P(c.refs[0]), b = P(c.refs[1]); c.value = Math.hypot(b.x - a.x, b.y - a.y); }
    } else if (c.type === 'hdist') { const a = P(c.refs[0]), b = P(c.refs[1]); c.value = b.x - a.x; }
    else if (c.type === 'vdist') { const a = P(c.refs[0]), b = P(c.refs[1]); c.value = b.y - a.y; }
    else if (c.type === 'radius' || c.type === 'diameter') {
      const e = P(c.refs[0]);
      const r = e.type === 'circle' ? e.r : arcInfo(m, e).r;
      c.value = c.type === 'radius' ? r : 2 * r;
    } else if (c.type === 'angle') {
      const l1 = P(c.refs[0]), l2 = P(c.refs[1]);
      const a1 = P(l1.a), b1 = P(l1.b), a2 = P(l2.a), b2 = P(l2.b);
      const t1 = Math.atan2(b1.y - a1.y, b1.x - a1.x), t2 = Math.atan2(b2.y - a2.y, b2.x - a2.x);
      let d = ((t2 - t1) * 180) / Math.PI; while (d > 180) d -= 360; while (d <= -180) d += 360;
      c.value = d;
    }
  }

  function updatePreview(wx, wy) {
    const pv = dimDraft.preview;
    if (!pv) return;
    const s = sk(), m = byId(s);
    const P = (id) => m.get(id);
    const auto = dimDraft.base.auto;
    if (auto && pv.refs.length === 2 && P(pv.refs[0])?.type === 'point' && P(pv.refs[1])?.type === 'point') {
      const a = P(pv.refs[0]), b = P(pv.refs[1]);
      const minx = Math.min(a.x, b.x), maxx = Math.max(a.x, b.x), miny = Math.min(a.y, b.y), maxy = Math.max(a.y, b.y);
      const tol = 4 / view().scale;
      if ((wy > maxy + tol || wy < miny - tol) && wx >= minx - tol && wx <= maxx + tol) pv.type = 'hdist';
      else if ((wx > maxx + tol || wx < minx - tol) && wy >= miny - tol && wy <= maxy + tol) pv.type = 'vdist';
      else pv.type = 'distance';
      measureDim(pv);
    }
    // offsets
    if (pv.type === 'distance') {
      let a, b;
      if (pv.refs.length === 1) { const l = P(pv.refs[0]); a = P(l.a); b = P(l.b); }
      else if (P(pv.refs[1]).type === 'line') { const p = P(pv.refs[0]), l = P(pv.refs[1]); const la = P(l.a), lb = P(l.b); const dx = lb.x - la.x, dy = lb.y - la.y; const t = ((p.x - la.x) * dx + (p.y - la.y) * dy) / (dx * dx + dy * dy || 1); a = p; b = { x: la.x + dx * t, y: la.y + dy * t }; }
      else { a = P(pv.refs[0]); b = P(pv.refs[1]); }
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      pv.off = ((wx - a.x) * -dy + (wy - a.y) * dx) / d;
    } else if (pv.type === 'hdist') { const a = P(pv.refs.length === 2 ? pv.refs[0] : null) || P(P(pv.refs[0]).a); const b = P(pv.refs[1]) || P(P(pv.refs[0]).b); pv.off = wy - Math.max(a.y, b.y); }
    else if (pv.type === 'vdist') { const a = P(pv.refs[0]), b = P(pv.refs[1]); pv.off = wx - Math.max(a.x, b.x); }
    else if (pv.type === 'radius' || pv.type === 'diameter') {
      const e = P(pv.refs[0]);
      const c = e.type === 'circle' ? P(e.c) : (() => { const ai = arcInfo(m, e); return { x: ai.cx, y: ai.cy }; })();
      pv.off = Math.atan2(wy - c.y, wx - c.x);
    } else if (pv.type === 'angle') {
      const l1 = P(pv.refs[0]), l2 = P(pv.refs[1]);
      const a1 = P(l1.a), b1 = P(l1.b), a2 = P(l2.a), b2 = P(l2.b);
      const d1 = [b1.x - a1.x, b1.y - a1.y], d2 = [b2.x - a2.x, b2.y - a2.y];
      const den = d1[0] * d2[1] - d1[1] * d2[0];
      if (Math.abs(den) > 1e-9) { const t = ((a2.x - a1.x) * d2[1] - (a2.y - a1.y) * d2[0]) / den; pv.off = Math.hypot(wx - (a1.x + d1[0] * t), wy - (a1.y + d1[1] * t)); }
    }
  }

  function queueFocus() { setTimeout(() => { inputEl?.focus(); inputEl?.select(); }, 20); }

  function openDimEdit(c) {
    if (!c) return;
    const s = sk(), m = byId(s);
    const gm = dimGeom(s, c, m);
    if (!gm) return;
    const [lx, ly] = W2S(gm.label[0], gm.label[1]);
    dimEdit = { x: lx, y: ly, value: c.expr ?? fmt(c.value ?? 0), c, draft: null };
    queueFocus();
  }

  function commitDimEdit() {
    const de = dimEdit;
    if (!de) return;
    const txt = String(de.value).trim();
    try {
      const v = evalExpr(txt, app.scope);
      if (de.c) {
        app.sketchApply((s2) => { const c = s2.constraints.find((x) => x.id === de.c.id); if (c) { c.expr = txt; c.value = v; } });
      } else if (de.draft) {
        const pv = de.draft;
        app.sketchApply((s2) => {
          const c = { id: OPS.nid(s2, 'd'), type: pv.type, refs: pv.refs.slice(), expr: txt, value: v, off: pv.off };
          if (pv.type === 'distance' && v < 0) c.expr = String(Math.abs(v));
          s2.constraints.push(c);
        });
      }
      const st = app.solveInfo;
      if (st && (st.status === 'conflict')) app.toast('That dimension conflicts with existing constraints. Undo (Ctrl+Z) or change the value.', 'error');
    } catch (err) {
      app.toast('Invalid value: ' + err.message, 'error');
      return;
    }
    dimEdit = null; dimDraft = null;
  }
  function cancelDimEdit() { dimEdit = null; dimDraft = null; redraw(); }

  // ---------- move / drag ----------
  function onPointerMove(e) {
    const [mx, my] = pos(e);
    mouse = { x: mx, y: my, sx: 0, sy: 0 };
    if (panning) {
      const v = view();
      const dx = e.clientX - panning.x, dy = e.clientY - panning.y;
      panning.moved = Math.max(panning.moved, Math.abs(dx) + Math.abs(dy));
      app.sketchView = { ...v, cx: panning.cx - dx / v.scale, cy: panning.cy + dy / v.scale };
      return;
    }
    const t = app.sketchTool;
    if (dragging) return doDrag(mx, my);
    if (boxSel) { boxSel.x1 = mx; boxSel.y1 = my; redraw(); return; }
    if (dimDraft && dimDraft.stage === 'place') { const [wx, wy] = S2W(mx, my); updatePreview(wx, wy); }
    if (t !== 'select') snap = snapPoint(mx, my, { allowCurve: t !== 'dim' });
    else { const [wx, wy] = S2W(mx, my); snap = { x: wx, y: wy, kind: 'free' }; }
    const h = t === 'select' || t === 'dim' || t === 'fillet' ? hit(mx, my, { curves: t !== 'fillet' }) : null;
    const nid = h ? h.id : null;
    if (nid !== hoverId) hoverId = nid;
    cv.style.cursor = t === 'select' ? (h ? 'pointer' : 'default') : 'crosshair';
    redraw();
  }

  function doDrag(mx, my) {
    const d = dragging;
    const [wx, wy] = S2W(mx, my);
    if (d.kind === 'label') {
      const s = sk(), c = s.constraints.find((x) => x.id === d.id);
      if (!c) return;
      const m = byId(s), P = (id) => m.get(id);
      d.moved = true;
      let off = c.off;
      if (c.type === 'distance') {
        let a, b;
        if (c.refs.length === 1) { const l = P(c.refs[0]); a = P(l.a); b = P(l.b); } else { a = P(c.refs[0]); b = P(c.refs[1]); }
        if (a && b && b.x !== undefined) { const dx = b.x - a.x, dy = b.y - a.y, dd = Math.hypot(dx, dy) || 1; off = ((wx - a.x) * -dy + (wy - a.y) * dx) / dd; }
      } else if (c.type === 'hdist') off = wy - Math.max(P(c.refs[0]).y, P(c.refs[1]).y);
      else if (c.type === 'vdist') off = wx - Math.max(P(c.refs[0]).x, P(c.refs[1]).x);
      else if (c.type === 'radius' || c.type === 'diameter') {
        const e = P(c.refs[0]); const cc = e.type === 'circle' ? P(e.c) : (() => { const ai = arcInfo(m, e); return { x: ai.cx, y: ai.cy }; })();
        off = Math.atan2(wy - cc.y, wx - cc.x);
      }
      c.off = off;
      app.touch({ rebuild: false });
      return;
    }
    d.moved = true;
    app.sketchLive((s) => {
      const m = byId(s);
      if (d.kind === 'point') {
        const p = m.get(d.id);
        if (p.fixed || p.ref) return null;
        let tx = wx, ty = wy;
        if (app.snapOn) { const g = gridStep(); tx = Math.round(wx / g) * g; ty = Math.round(wy / g) * g; }
        const h = hit(mx, my, { curves: false, exclude: [d.id] });
        if (h && h.kind === 'point') { tx = h.e.x; ty = h.e.y; d.mergeTo = h.id; } else d.mergeTo = null;
        return { drag: { id: d.id, x: tx, y: ty } };
      }
      const e = m.get(d.id);
      const dx = wx - d.last[0], dy = wy - d.last[1];
      d.last = [wx, wy];
      if (e.type === 'circle') {
        const c = m.get(e.c);
        const nr = Math.hypot(wx - c.x, wy - c.y);
        // if grabbed near edge: resize; otherwise move
        if (d.mode === undefined) d.mode = Math.abs(Math.hypot(d.start[0] - c.x, d.start[1] - c.y) - e.r) < 12 / view().scale ? 'resize' : 'move';
        if (d.mode === 'resize') e.r = Math.max(0.01, nr);
        else { c.x += dx; c.y += dy; }
        return {};
      }
      for (const pid of OPS.pointsOf(e)) { const p = m.get(pid); if (p && !p.fixed && !p.ref) { p.x += dx; p.y += dy; } }
      return {};
    });
    redraw();
  }

  function onPointerUp(e) {
    cv.releasePointerCapture?.(e.pointerId);
    if (panning) {
      const was = panning; panning = null;
      if (was.right && was.moved < 4) rightClick();
      return;
    }
    if (dragging) {
      const d = dragging; dragging = null;
      if (d.kind === 'label') {
        if (d.moved) app.touch({ rebuild: false });
        return;
      }
      if (d.moved) {
        if (d.mergeTo) {
          const target = d.mergeTo;
          app.sketchApply((s) => OPS.addConstraint(s, 'coincident', [d.id, target]));
        } else app.touch();
      }
      hint = toolHint('select');
      return;
    }
    if (boxSel) {
      const b = boxSel; boxSel = null;
      if (Math.abs(b.x1 - b.x0) > 4 || Math.abs(b.y1 - b.y0) > 4) {
        const s = sk(), m = byId(s);
        const [ax, ay] = S2W(Math.min(b.x0, b.x1), Math.max(b.y0, b.y1)), [bx, by] = S2W(Math.max(b.x0, b.x1), Math.min(b.y0, b.y1));
        const inside = (p) => p && p.x >= ax && p.x <= bx && p.y >= ay && p.y <= by;
        const ids = [];
        for (const en of s.entities) {
          if (en.ref) continue;
          if (en.type === 'point') { if (inside(en)) ids.push(en.id); }
          else { const pts = OPS.pointsOf(en).map((i) => m.get(i)); if (pts.length && pts.every(inside)) ids.push(en.id); }
        }
        app.sketchSel = b.add ? [...new Set([...app.sketchSel, ...ids])] : ids;
      }
      redraw();
    }
  }

  function onDblClick(e) {
    const [mx, my] = pos(e);
    if (app.sketchTool === 'select') {
      for (const r of labelRects) if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) { openDimEdit(sk().constraints.find((c) => c.id === r.id)); return; }
    }
    if (app.sketchTool === 'spline' && draft && draft.pts.length >= 2) {
      // last click of the double click already added a duplicate point
      draft.pts.pop();
      if (draft.pts.length >= 2) finishSpline(false);
    }
  }

  function rightClick() {
    const t = app.sketchTool;
    if (t === 'spline' && draft?.pts?.length >= 2) { finishSpline(false); return; }
    if (draft || dimDraft) { draft = null; dimDraft = null; hint = toolHint(t); redraw(); return; }
    if (t !== 'select') app.sketchTool = 'select';
  }

  function onWheel(e) {
    e.preventDefault();
    const [mx, my] = pos(e);
    const v = view();
    const [wx, wy] = S2W(mx, my);
    const k = Math.exp(-e.deltaY * 0.0015);
    const ns = Math.max(0.05, Math.min(500, v.scale * k));
    app.sketchView = { ...v, scale: ns, cx: wx - (mx - size.w / 2) / ns, cy: wy + (my - size.h / 2) / ns };
  }

  // ---------- keyboard ----------
  function onKey(e) {
    if (app.mode !== 'sketch') return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.key === ' ') { spaceDown = e.type === 'keydown'; return; }
    if (e.type !== 'keydown') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === 'Escape') {
      if (dimEdit) { cancelDimEdit(); return; }
      if (draft || dimDraft) {
        if (app.sketchTool === 'spline' && draft?.pts?.length >= 2) finishSpline(false);
        else { draft = null; dimDraft = null; hint = toolHint(app.sketchTool); }
        redraw();
      } else if (app.sketchTool !== 'select') app.sketchTool = 'select';
      else app.sketchSel = [];
      e.preventDefault();
      return;
    }
    if (k === 'Enter' && app.sketchTool === 'spline' && draft?.pts?.length >= 2) { finishSpline(false); e.preventDefault(); return; }
    if (k === 'Delete' || k === 'Backspace') {
      deleteSelection();
      e.preventDefault();
      return;
    }
    const map = { l: 'line', r: 'rect', c: 'circle', a: 'arc', s: 'spline', p: 'point', d: 'dim', o: 'slot', g: 'polygon', f: 'fillet', v: 'select' };
    if (map[k.toLowerCase()]) { app.sketchTool = map[k.toLowerCase()]; e.preventDefault(); }
  }
  function deleteSelection() {
    const sel = app.sketchSel;
    if (!sel.length) return;
    app.sketchApply((s) => {
      const cons = sel.filter((i) => s.constraints.some((c) => c.id === i));
      s.constraints = s.constraints.filter((c) => !cons.includes(c.id));
      OPS.deleteEntities(s, sel.filter((i) => !cons.includes(i)));
    });
    app.sketchSel = [];
  }
  onMount(() => {
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    window.__sketchDelete = deleteSelection;
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); };
  });
</script>

<div class="sk" bind:this={wrap}>
  <canvas
    bind:this={cv}
    data-testid="sketch-canvas"
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    ondblclick={onDblClick}
    onwheel={onWheel}
    oncontextmenu={(e) => e.preventDefault()}
  ></canvas>
  {#if dimEdit}
    <form class="dimedit" style="left:{Math.min(size.w - 190, Math.max(4, dimEdit.x - 80))}px;top:{Math.min(size.h - 40, Math.max(4, dimEdit.y + 16))}px" onsubmit={(e) => { e.preventDefault(); commitDimEdit(); }}>
      <input bind:this={inputEl} bind:value={dimEdit.value} aria-label="Dimension value or expression" spellcheck="false" onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); cancelDimEdit(); } }} />
      <button type="submit">OK</button>
    </form>
  {/if}
  <div class="hint">{hint}</div>
</div>

<style>
  .sk { position: absolute; inset: 0; }
  canvas { display: block; touch-action: none; }
  .hint { position: absolute; left: 12px; top: 10px; background: #0f1a24d9; color: #bcd3e6; padding: 4px 10px; border-radius: 5px; font-size: 12px; max-width: 70%; pointer-events: none; border: 1px solid #2c4358; }
  .dimedit { position: absolute; display: flex; gap: 4px; background: #0f1a24; border: 1px solid #ffb74d; padding: 4px; border-radius: 6px; z-index: 6; box-shadow: 0 6px 20px #0008; }
  .dimedit input { width: 130px; background: #17293a; color: #fff; border: 1px solid #38546d; border-radius: 4px; padding: 4px 6px; font: 13px ui-monospace, monospace; }
  .dimedit button { background: #ffb74d; border: 0; border-radius: 4px; font-weight: 700; padding: 0 10px; cursor: pointer; color: #231500; }
</style>

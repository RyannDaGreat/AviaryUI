// Programmatic sketch/feature builder used by the demo models and by UI sketch macros.
import { ensureSketchRefs } from './model.js';

let uidCounter = 0;
export function uid(prefix = 'e') {
  uidCounter++;
  return prefix + Date.now().toString(36).slice(-4) + (uidCounter + Math.floor(Math.random() * 1296)).toString(36);
}

export class SB {
  constructor(id, name, plane = { kind: 'std', name: 'XY', offset: '0' }) {
    this.f = { id, type: 'sketch', name, plane, entities: [], constraints: [] };
    ensureSketchRefs(this.f);
    this.n = 0;
  }
  nid(p) { return `${p}${++this.n}`; }
  P(x, y, fixed = false) {
    const id = this.nid('p');
    this.f.entities.push({ id, type: 'point', x, y, ...(fixed ? { fixed: true } : {}) });
    return id;
  }
  L(a, b, construction = false) {
    const id = this.nid('l');
    this.f.entities.push({ id, type: 'line', a, b, ...(construction ? { construction: true } : {}) });
    return id;
  }
  C(c, r, construction = false) {
    const id = this.nid('c');
    this.f.entities.push({ id, type: 'circle', c, r, ...(construction ? { construction: true } : {}) });
    return id;
  }
  A(c, a, b, construction = false) {
    const id = this.nid('a');
    this.f.entities.push({ id, type: 'arc', c, a, b, ...(construction ? { construction: true } : {}) });
    return id;
  }
  S(pts, closed = false) {
    const id = this.nid('s');
    this.f.entities.push({ id, type: 'spline', pts, closed });
    return id;
  }
  G(c, params) {
    const id = this.nid('g');
    this.f.entities.push({ id, type: 'gear', c, ...params });
    return id;
  }
  con(type, refs, extra = {}) {
    const id = this.nid('k');
    this.f.constraints.push({ id, type, refs, ...extra });
    return id;
  }
  dim(type, refs, expr, extra = {}) {
    const id = this.nid('d');
    this.f.constraints.push({ id, type, refs, expr: String(expr), ...extra });
    return id;
  }
  poly(pts, closed = true) {
    const ids = pts.map(([x, y]) => this.P(x, y));
    const lines = [];
    const n = closed ? ids.length : ids.length - 1;
    for (let i = 0; i < n; i++) lines.push(this.L(ids[i], ids[(i + 1) % ids.length]));
    return { p: ids, l: lines };
  }
  rect(x0, y0, x1, y1) {
    const r = this.poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], true);
    this.con('horizontal', [r.l[0]]);
    this.con('horizontal', [r.l[2]]);
    this.con('vertical', [r.l[1]]);
    this.con('vertical', [r.l[3]]);
    return r;
  }
  /** rounded rectangle centred at (cx,cy). returns pts/lines/arcs. dims optional via exprs {w,h,r} */
  roundRect(cx, cy, w, h, r, ex = {}) {
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
    const b1 = this.P(x0 + r, y0), b2 = this.P(x1 - r, y0);
    const r1 = this.P(x1, y0 + r), r2 = this.P(x1, y1 - r);
    const t1 = this.P(x1 - r, y1), t2 = this.P(x0 + r, y1);
    const l1 = this.P(x0, y1 - r), l2 = this.P(x0, y0 + r);
    const cBR = this.P(x1 - r, y0 + r), cTR = this.P(x1 - r, y1 - r), cTL = this.P(x0 + r, y1 - r), cBL = this.P(x0 + r, y0 + r);
    const lb = this.L(b1, b2), lr = this.L(r1, r2), lt = this.L(t1, t2), ll = this.L(l1, l2);
    const aBR = this.A(cBR, b2, r1), aTR = this.A(cTR, r2, t1), aTL = this.A(cTL, t2, l1), aBL = this.A(cBL, l2, b1);
    this.con('horizontal', [lb]); this.con('horizontal', [lt]); this.con('vertical', [lr]); this.con('vertical', [ll]);
    this.con('tangent', [lb, aBR]); this.con('tangent', [lr, aBR]); this.con('tangent', [lr, aTR]); this.con('tangent', [lt, aTR]);
    this.con('tangent', [lt, aTL]); this.con('tangent', [ll, aTL]); this.con('tangent', [ll, aBL]); this.con('tangent', [lb, aBL]);
    this.con('equal', [aBR, aTR]); this.con('equal', [aTR, aTL]); this.con('equal', [aTL, aBL]);
    if (ex.r !== undefined) this.dim('radius', [aBR], ex.r);
    if (ex.w !== undefined) this.dim('distance', [lb], ex.w);
    if (ex.h !== undefined) this.dim('distance', [ll], ex.h);
    if (ex.center && ex.w !== undefined && ex.h !== undefined) {
      this.dim('hdist', ['O', b1], `-(${ex.w})/2`);
      this.dim('vdist', ['O', l2], `-(${ex.h})/2`);
    }
    return { lines: [lb, lr, lt, ll], arcs: [aBR, aTR, aTL, aBL], pts: { b1, b2, r1, r2, t1, t2, l1, l2 } };
  }
  /** slot from (x1,y1) to (x2,y2) with radius r; centres at the two ends */
  slot(x1, y1, x2, y2, r) {
    const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy);
    const nx = (-dy / d) * r, ny = (dx / d) * r;
    const c1 = this.P(x1, y1), c2 = this.P(x2, y2);
    const a1 = this.P(x1 + nx, y1 + ny), a2 = this.P(x1 - nx, y1 - ny);
    const b1 = this.P(x2 - nx, y2 - ny), b2 = this.P(x2 + nx, y2 + ny);
    const l1 = this.L(a2, b1), l2 = this.L(b2, a1);
    const arc2 = this.A(c2, b1, b2), arc1 = this.A(c1, a1, a2);
    this.con('tangent', [l1, arc2]); this.con('tangent', [l1, arc1]);
    this.con('tangent', [l2, arc2]); this.con('tangent', [l2, arc1]);
    this.con('equal', [arc1, arc2]);
    return { c1, c2, lines: [l1, l2], arcs: [arc1, arc2] };
  }
  build() { return this.f; }
}

export const feat = {
  extrude: (id, name, sketch, o = {}) => ({ id, type: 'extrude', name, sketch, regions: 'all', dist: '10', dist2: '0', mode: 'one', reverse: false, taper: '0', op: 'new', target: 'all', ...o }),
  revolve: (id, name, sketch, o = {}) => ({ id, type: 'revolve', name, sketch, regions: 'all', axis: 'AY', angle: '360', reverse: false, op: 'new', target: 'all', ...o }),
  fillet: (id, name, o = {}) => ({ id, type: 'fillet', name, target: 'all', mode: 'fillet', size: '1', edges: [], ...o }),
  pattern: (id, name, source, o = {}) => ({ id, type: 'pattern', name, kind: 'linear', source, dir: 'X', count: '2', spacing: '10', count2: '1', spacing2: '10', dir2: 'Y', cx: '0', cy: '0', cz: '0', angle: '360', ...o }),
  mirror: (id, name, source, o = {}) => ({ id, type: 'mirror', name, source, plane: 'YZ', offset: '0', target: 'all', ...o }),
  move: (id, name, o = {}) => ({ id, type: 'move', name, target: 'all', tx: '0', ty: '0', tz: '0', rx: '0', ry: '0', rz: '0', ...o }),
};

export function newProject(name = 'Untitled') {
  return { app: 'penguin-cad', version: 1, name, params: [], features: [] };
}

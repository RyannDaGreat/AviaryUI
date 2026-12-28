// Sketch editing operations (pure functions that mutate a sketch feature object).
import { byId, arcInfo, TAU } from './sketchgeom.js';

export function nid(sk, prefix) {
  let n = 1;
  const ids = new Set(sk.entities.map((e) => e.id).concat(sk.constraints.map((c) => c.id)));
  // use a counter stored on the sketch to keep ids monotonic
  n = (sk._n || 0) + 1;
  while (ids.has(prefix + n)) n++;
  sk._n = n;
  return prefix + n;
}
// `_n` is stripped from saved files by the JSON replacer (underscore keys); recompute lazily if missing.

export const isCurve = (e) => e && (e.type === 'line' || e.type === 'circle' || e.type === 'arc');
export const isCA = (e) => e && (e.type === 'circle' || e.type === 'arc');

export function addPoint(sk, x, y) {
  const id = nid(sk, 'p');
  sk.entities.push({ id, type: 'point', x, y });
  return id;
}
export function addLine(sk, a, b, construction = false) {
  const id = nid(sk, 'l');
  sk.entities.push({ id, type: 'line', a, b, ...(construction ? { construction: true } : {}) });
  return id;
}
export function addCircle(sk, c, r, construction = false) {
  const id = nid(sk, 'c');
  sk.entities.push({ id, type: 'circle', c, r, ...(construction ? { construction: true } : {}) });
  return id;
}
export function addArc(sk, c, a, b) {
  const id = nid(sk, 'a');
  sk.entities.push({ id, type: 'arc', c, a, b });
  return id;
}
export function addSpline(sk, pts, closed) {
  const id = nid(sk, 's');
  sk.entities.push({ id, type: 'spline', pts, closed: !!closed });
  return id;
}
export function addConstraint(sk, type, refs, extra = {}) {
  const dup = sk.constraints.find((c) => c.type === type && c.refs.length === refs.length && refs.every((r, i) => c.refs[i] === r) && !extra.expr);
  if (dup) return dup.id;
  const id = nid(sk, 'k');
  sk.constraints.push({ id, type, refs, ...extra });
  return id;
}

export function addRect(sk, x0, y0, x1, y1) {
  const p = [addPoint(sk, x0, y0), addPoint(sk, x1, y0), addPoint(sk, x1, y1), addPoint(sk, x0, y1)];
  const l = [addLine(sk, p[0], p[1]), addLine(sk, p[1], p[2]), addLine(sk, p[2], p[3]), addLine(sk, p[3], p[0])];
  addConstraint(sk, 'horizontal', [l[0]]); addConstraint(sk, 'horizontal', [l[2]]);
  addConstraint(sk, 'vertical', [l[1]]); addConstraint(sk, 'vertical', [l[3]]);
  return { p, l };
}

export function addRoundRect(sk, x0, y0, x1, y1, r) {
  const w = x1 - x0, h = y1 - y0;
  const sx = Math.sign(w) || 1, sy = Math.sign(h) || 1;
  const ax = Math.min(x0, x1), ay = Math.min(y0, y1), bx = Math.max(x0, x1), by = Math.max(y0, y1);
  r = Math.min(r, (bx - ax) / 2 - 1e-3, (by - ay) / 2 - 1e-3);
  void sx; void sy;
  const P = (x, y) => addPoint(sk, x, y);
  const b1 = P(ax + r, ay), b2 = P(bx - r, ay), r1 = P(bx, ay + r), r2 = P(bx, by - r);
  const t1 = P(bx - r, by), t2 = P(ax + r, by), l1 = P(ax, by - r), l2 = P(ax, ay + r);
  const cBR = P(bx - r, ay + r), cTR = P(bx - r, by - r), cTL = P(ax + r, by - r), cBL = P(ax + r, ay + r);
  const lb = addLine(sk, b1, b2), lr = addLine(sk, r1, r2), lt = addLine(sk, t1, t2), ll = addLine(sk, l1, l2);
  const aBR = addArc(sk, cBR, b2, r1), aTR = addArc(sk, cTR, r2, t1), aTL = addArc(sk, cTL, t2, l1), aBL = addArc(sk, cBL, l2, b1);
  addConstraint(sk, 'horizontal', [lb]); addConstraint(sk, 'horizontal', [lt]); addConstraint(sk, 'vertical', [lr]); addConstraint(sk, 'vertical', [ll]);
  for (const [l, a] of [[lb, aBR], [lr, aBR], [lr, aTR], [lt, aTR], [lt, aTL], [ll, aTL], [ll, aBL], [lb, aBL]]) addConstraint(sk, 'tangent', [l, a]);
  addConstraint(sk, 'equal', [aBR, aTR]); addConstraint(sk, 'equal', [aTR, aTL]); addConstraint(sk, 'equal', [aTL, aBL]);
  return { lines: [lb, lr, lt, ll] };
}

export function addSlot(sk, x1, y1, x2, y2, r) {
  const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 1e-6;
  const nx = (-dy / d) * r, ny = (dx / d) * r;
  const c1 = addPoint(sk, x1, y1), c2 = addPoint(sk, x2, y2);
  const a1 = addPoint(sk, x1 + nx, y1 + ny), a2 = addPoint(sk, x1 - nx, y1 - ny);
  const b1 = addPoint(sk, x2 - nx, y2 - ny), b2 = addPoint(sk, x2 + nx, y2 + ny);
  const l1 = addLine(sk, a2, b1), l2 = addLine(sk, b2, a1);
  const arc2 = addArc(sk, c2, b1, b2), arc1 = addArc(sk, c1, a1, a2);
  for (const [l, a] of [[l1, arc2], [l1, arc1], [l2, arc2], [l2, arc1]]) addConstraint(sk, 'tangent', [l, a]);
  addConstraint(sk, 'equal', [arc1, arc2]);
  return { lines: [l1, l2] };
}

export function addPolygon(sk, cx, cy, x, y, n) {
  const c = addPoint(sk, cx, cy);
  const r = Math.hypot(x - cx, y - cy) || 1;
  const a0 = Math.atan2(y - cy, x - cx);
  const circ = addCircle(sk, c, r, true);
  const pts = [];
  for (let i = 0; i < n; i++) pts.push(addPoint(sk, cx + r * Math.cos(a0 + (TAU * i) / n), cy + r * Math.sin(a0 + (TAU * i) / n)));
  const lines = pts.map((p, i) => addLine(sk, p, pts[(i + 1) % n]));
  pts.forEach((p) => addConstraint(sk, 'pointOn', [p, circ]));
  for (let i = 1; i < n; i++) addConstraint(sk, 'equal', [lines[0], lines[i]]);
  return { lines, center: c };
}

/** circle through three points -> {cx,cy,r} or null */
export function circum(a, b, c) {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-9) return null;
  const a2 = a[0] ** 2 + a[1] ** 2, b2 = b[0] ** 2 + b[1] ** 2, c2 = c[0] ** 2 + c[1] ** 2;
  const cx = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d;
  const cy = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  return { cx, cy, r: Math.hypot(a[0] - cx, a[1] - cy) };
}

/** Fillet the corner at shared point P between two lines with radius r. Returns error string or null. */
export function filletCorner(sk, ptId, r) {
  const m = byId(sk);
  const P = m.get(ptId);
  const lines = sk.entities.filter((e) => e.type === 'line' && (e.a === ptId || e.b === ptId));
  if (!P || lines.length !== 2) return 'Click a corner where exactly two lines meet.';
  const info = lines.map((l) => {
    const other = m.get(l.a === ptId ? l.b : l.a);
    const dx = other.x - P.x, dy = other.y - P.y, len = Math.hypot(dx, dy);
    return { l, other, u: [dx / len, dy / len], len, atA: l.a === ptId };
  });
  const [A, B] = info;
  const cosT = A.u[0] * B.u[0] + A.u[1] * B.u[1];
  const theta = Math.acos(Math.max(-1, Math.min(1, cosT)));
  if (theta < 0.05 || theta > Math.PI - 0.05) return 'Lines are (nearly) parallel.';
  const t = r / Math.tan(theta / 2);
  if (t > A.len - 1e-6 || t > B.len - 1e-6) return 'Radius is too large for these lines.';
  const T1 = [P.x + A.u[0] * t, P.y + A.u[1] * t], T2 = [P.x + B.u[0] * t, P.y + B.u[1] * t];
  const bis = [A.u[0] + B.u[0], A.u[1] + B.u[1]];
  const bl = Math.hypot(...bis);
  const cd = r / Math.sin(theta / 2);
  const C = [P.x + (bis[0] / bl) * cd, P.y + (bis[1] / bl) * cd];
  const p1 = addPoint(sk, T1[0], T1[1]), p2 = addPoint(sk, T2[0], T2[1]), pc = addPoint(sk, C[0], C[1]);
  if (A.atA) A.l.a = p1; else A.l.b = p1;
  if (B.atA) B.l.a = p2; else B.l.b = p2;
  // arc CCW from a to b: decide order by cross product
  const cr = (T1[0] - C[0]) * (T2[1] - C[1]) - (T1[1] - C[1]) * (T2[0] - C[0]);
  const arc = cr > 0 ? addArc(sk, pc, p1, p2) : addArc(sk, pc, p2, p1);
  addConstraint(sk, 'tangent', [A.l.id, arc]);
  addConstraint(sk, 'tangent', [B.l.id, arc]);
  // drop point if unused
  const used = sk.entities.some((e) => e.id !== ptId && ((e.a === ptId) || (e.b === ptId) || (e.c === ptId) || (e.pts && e.pts.includes(ptId))));
  if (!used) deleteEntities(sk, [ptId]);
  return null;
}

/** Delete entities (and dependants). */
export function deleteEntities(sk, ids) {
  const del = new Set(ids);
  for (const i of [...del]) if (sk.entities.find((e) => e.id === i)?.ref) del.delete(i);
  const m = byId(sk);
  // deleting a point deletes curves that use it
  let changed = true;
  while (changed) {
    changed = false;
    for (const e of sk.entities) {
      if (del.has(e.id) || e.ref) continue;
      const uses = e.type === 'line' ? [e.a, e.b] : e.type === 'circle' ? [e.c] : e.type === 'arc' ? [e.c, e.a, e.b] : e.type === 'spline' ? e.pts : e.type === 'gear' ? [e.c] : [];
      if (e.type === 'point') continue;
      if (e.type === 'circle' || e.type === 'arc' || e.type === 'line') {
        if (uses.some((u) => del.has(u) && m.get(u)?.type === 'point')) { del.add(e.id); changed = true; }
      }
    }
  }
  const stillUsed = new Set();
  for (const e of sk.entities) {
    if (del.has(e.id) || e.type === 'point') continue;
    const uses = e.type === 'line' ? [e.a, e.b] : e.type === 'circle' ? [e.c] : e.type === 'arc' ? [e.c, e.a, e.b] : e.type === 'spline' ? e.pts : e.type === 'gear' ? [e.c] : [];
    uses.forEach((u) => stillUsed.add(u));
  }
  // remove orphan points that belonged to deleted curves
  for (const e of sk.entities) {
    if (!del.has(e.id) || e.type === 'point') continue;
    const uses = e.type === 'line' ? [e.a, e.b] : e.type === 'circle' ? [e.c] : e.type === 'arc' ? [e.c, e.a, e.b] : e.type === 'spline' ? e.pts : e.type === 'gear' ? [e.c] : [];
    for (const u of uses) if (!stillUsed.has(u) && m.get(u) && !m.get(u).ref) del.add(u);
  }
  sk.entities = sk.entities.filter((e) => !del.has(e.id));
  sk.constraints = sk.constraints.filter((c) => !c.refs.some((r) => del.has(r)));
  return del;
}

const label = { coincident: 'Coincident', pointOn: 'Point on curve', horizontal: 'Horizontal', vertical: 'Vertical', parallel: 'Parallel', perpendicular: 'Perpendicular', collinear: 'Collinear', tangent: 'Tangent', equal: 'Equal', symmetric: 'Symmetric', midpoint: 'Midpoint', concentric: 'Concentric', fixed: 'Fix' };
export const constraintLabel = (t) => label[t] || t;

/** Apply a geometric constraint to the current selection (ordered ids). Returns {ok, msg} */
export function applyToSelection(sk, sel, type) {
  const m = byId(sk);
  const es = sel.map((i) => m.get(i)).filter(Boolean);
  const pts = es.filter((e) => e.type === 'point');
  const lines = es.filter((e) => e.type === 'line');
  const cas = es.filter(isCA);
  const curves = es.filter(isCurve);
  const need = (msg) => ({ ok: false, msg });
  const add = (t, refs) => addConstraint(sk, t, refs);
  let n = 0;
  switch (type) {
    case 'coincident':
      if (pts.length < 2) return need('Select two points (click one, shift-click the other).');
      for (let i = 1; i < pts.length; i++) { add('coincident', [pts[0].id, pts[i].id]); n++; }
      break;
    case 'concentric':
      if (cas.length < 2) return need('Select two circles/arcs.');
      add('concentric', [cas[0].id, cas[1].id]); n++;
      break;
    case 'horizontal': case 'vertical':
      if (lines.length) { lines.forEach((l) => { add(type, [l.id]); n++; }); }
      else if (pts.length >= 2) { for (let i = 1; i < pts.length; i++) { add(type, [pts[0].id, pts[i].id]); n++; } }
      else return need('Select line(s) or two points.');
      break;
    case 'parallel': case 'perpendicular': case 'collinear':
      if (lines.length < 2) return need('Select two lines.');
      for (let i = 1; i < lines.length; i++) { add(type, [lines[0].id, lines[i].id]); n++; }
      break;
    case 'equal':
      if (lines.length >= 2 && !cas.length) { for (let i = 1; i < lines.length; i++) { add('equal', [lines[0].id, lines[i].id]); n++; } }
      else if (cas.length >= 2 && !lines.length) { for (let i = 1; i < cas.length; i++) { add('equal', [cas[0].id, cas[i].id]); n++; } }
      else return need('Select two lines, or two circles/arcs.');
      break;
    case 'tangent':
      if (curves.length !== 2 || (curves[0].type === 'line' && curves[1].type === 'line')) return need('Select a line and a circle/arc, or two circles/arcs.');
      add('tangent', [curves[0].id, curves[1].id]); n++;
      break;
    case 'symmetric':
      if (pts.length === 2 && lines.length === 1) { add('symmetric', [pts[0].id, pts[1].id, lines[0].id]); n++; }
      else if (pts.length === 3) { add('symmetric', [pts[0].id, pts[1].id, pts[2].id]); n++; }
      else return need('Select two points and a mirror line (or three points: centre last).');
      break;
    case 'midpoint':
      if (pts.length !== 1 || lines.length !== 1) return need('Select a point and a line.');
      add('midpoint', [pts[0].id, lines[0].id]); n++;
      break;
    case 'pointOn':
      if (pts.length !== 1 || curves.length < 1) return need('Select a point and a line/circle/arc.');
      add('pointOn', [pts[0].id, curves[0].id]); n++;
      break;
    case 'fixed': {
      let targets = pts.slice();
      if (!targets.length) for (const e of es) {
        const ids = e.type === 'line' ? [e.a, e.b] : e.type === 'circle' || e.type === 'arc' ? [e.c] : [];
        ids.forEach((i) => m.get(i) && targets.push(m.get(i)));
      }
      if (!targets.length) return need('Select points or curves to fix.');
      targets.forEach((p) => { add('fixed', [p.id]); n++; });
      break;
    }
    default: return need('Unknown constraint');
  }
  return { ok: true, msg: `${constraintLabel(type)} applied` + (n > 1 ? ` ×${n}` : '') };
}

export function pointsOf(e) {
  if (e.type === 'line') return [e.a, e.b];
  if (e.type === 'circle') return [e.c];
  if (e.type === 'arc') return [e.c, e.a, e.b];
  if (e.type === 'spline') return e.pts;
  if (e.type === 'gear') return [e.c];
  return [];
}

export { arcInfo };

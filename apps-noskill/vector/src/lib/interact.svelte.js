// Pointer / tool interaction engine.
import {
  app, commit, node, selNodes, topSelected, selectIds, clearSel, addNode, replaceNode, removeIds, containerArr,
  newStyle, defaultStroke, toast, zoomAt, zoomToRect, selBounds,
} from './store.svelte.js';
import {
  findNode, getBounds, getBoundsOf, applyMatrix, mkNode, toPathNode, cloneNode, mkStroke, solid, measureText, walkDoc,
} from './model.js';
import {
  mMul, mTranslate, mScale, mRotate, nodeSubs, P, insertPointAt, autoSmooth, segBez, segCount, bezNearest, subsBounds,
  cloneSubs, bezPoint, flattenSub, pointInSubs, rectsIntersect,
} from './geom.js';
import { hitTest, hitDeep } from './hit.js';
import { buildTargets, snapBox, snapPointTo } from './snap.js';
import { simplifyPoints } from './boolean.js';
import { clone, rad, deg } from './util.js';

export const ix = $state({
  rect: { left: 0, top: 0, width: 800, height: 600 },
  marquee: null,
  guides: [],
  gaps: [],
  preview: null, // {d, closed?}
  hoverId: null,
  cursor: 'default',
  space: false,
  pen: null, // {id, x, y} live pen path & cursor
  penCursor: null,
  dragging: false,
  tip: null,
});

let drag = null;
let panning = null;
let penState = null; // {id, si, drawing:boolean}
let pencilPts = null;

/* ---------- coordinate helpers ---------- */
export const toWorld = (e) => ({
  x: (e.clientX - ix.rect.left - app.view.x) / app.view.z,
  y: (e.clientY - ix.rect.top - app.view.y) / app.view.z,
});
export const toScreen = (x, y) => [x * app.view.z + app.view.x, y * app.view.z + app.view.y];
const pxw = (n) => n / app.view.z;
const rot2 = (x, y, r) => { const c = Math.cos(rad(r)), s = Math.sin(rad(r)); return [x * c - y * s, x * s + y * c]; };

/* ---------- frames & handles ---------- */
const SHAPES = ['rect', 'ellipse', 'polygon', 'star'];
export function frameOfNodes(nodes) {
  if (!nodes.length) return null;
  if (nodes.length === 1) {
    const n = nodes[0];
    if (SHAPES.includes(n.type)) return { cx: n.x + n.w / 2, cy: n.y + n.h / 2, w: n.w, h: n.h, rot: n.rot || 0, single: n };
    if (n.type === 'text' && !n.tpath) {
      const m = measureText(n);
      let x0 = n.x;
      if (n.align === 'center') x0 -= m.w / 2; else if (n.align === 'right') x0 -= m.w;
      const lcx = x0 + m.w / 2 - n.x, lcy = n.y - m.ascent + m.h / 2 - n.y;
      const [rx, ry] = rot2(lcx, lcy, n.rot || 0);
      return { cx: n.x + rx, cy: n.y + ry, w: m.w, h: m.h, rot: n.rot || 0, single: n };
    }
  }
  const b = getBoundsOf(nodes);
  if (!b) return null;
  return { cx: b.x + b.w / 2, cy: b.y + b.h / 2, w: b.w, h: b.h, rot: 0, single: nodes.length === 1 ? nodes[0] : null };
}
export const HANDLES = [
  { id: 'nw', hx: -1, hy: -1 }, { id: 'n', hx: 0, hy: -1 }, { id: 'ne', hx: 1, hy: -1 }, { id: 'e', hx: 1, hy: 0 },
  { id: 'se', hx: 1, hy: 1 }, { id: 's', hx: 0, hy: 1 }, { id: 'sw', hx: -1, hy: 1 }, { id: 'w', hx: -1, hy: 0 },
];
export function handlePos(f, h) {
  const [dx, dy] = rot2((h.hx * f.w) / 2, (h.hy * f.h) / 2, f.rot);
  return [f.cx + dx, f.cy + dy];
}
const CURS = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize' };
function resizeCursor(id, rot) {
  const base = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 }[id] + rot;
  const a = ((Math.round(base / 45) % 8) + 8) % 8 % 4;
  return ['ns-resize', 'nesw-resize', 'ew-resize', 'nwse-resize'][a];
}

/* ---------- snapping ---------- */
function snapTol() { return 6 / app.view.z; }
function targetsFor(exclude) {
  let ctx = null;
  if (app.enter) { const f = findNode(app.doc, app.enter); if (f) ctx = f.node.children; }
  return buildTargets(app.doc, exclude, ctx);
}
function snapPt(p, targets, e) {
  if (e && e.ctrlKey) { ix.guides = []; return p; }
  let q = { ...p };
  const grid = app.opts.snapGrid ? app.opts.gridSize : 0;
  if (app.opts.smartGuides && targets) {
    const s = snapPointTo(p, targets, snapTol(), grid);
    ix.guides = s.guides;
    return { x: s.x, y: s.y };
  }
  if (grid) { q.x = Math.round(q.x / grid) * grid; q.y = Math.round(q.y / grid) * grid; }
  ix.guides = [];
  return q;
}

/* ---------- editing helpers ---------- */
function snapshotSel() {
  return topSelected().map((n) => ({ id: n.id, orig: clone(n) }));
}
function applyToOrigs(origs, m) {
  for (const o of origs) {
    const f = findNode(app.doc, o.id);
    if (!f) continue;
    f.arr[f.index] = applyMatrix(clone(o.orig), m);
  }
}
function ensurePath(id) {
  const f = findNode(app.doc, id);
  if (!f) return null;
  if (f.node.type === 'path') return f.node;
  if (f.node.type === 'group' || f.node.type === 'text') return null;
  f.arr[f.index] = toPathNode(clone(f.node));
  return findNode(app.doc, id).node;
}
export function editSubs(n) {
  if (!n) return null;
  if (n.type === 'path') return n.subs;
  if (n.type === 'group' || n.type === 'text') return null;
  return nodeSubs(n);
}
const key = (s, i) => `${s}:${i}`;
const parseKey = (k) => k.split(':').map(Number);

/* ---------- text editing ---------- */
export function beginTextEdit(id) {
  app.editText = id;
  app.sel = [id];
}
export function endTextEdit() {
  const id = app.editText;
  if (!id) return;
  app.editText = null;
  const n = node(id);
  if (n && !String(n.text).trim()) removeIds([id]);
  commit();
}

/* ---------- pointer entry points ---------- */
export function onDown(e) {
  if (e.button === 1 || (e.button === 0 && (ix.space || app.tool === 'hand'))) {
    panning = { sx: e.clientX, sy: e.clientY, vx: app.view.x, vy: app.view.y };
    ix.cursor = 'grabbing';
    return;
  }
  if (e.button !== 0) return;
  const p = toWorld(e);
  ix.dragging = true;
  switch (app.tool) {
    case 'select': return downSelect(e, p);
    case 'direct': return downDirect(e, p);
    case 'pen': return downPen(e, p);
    case 'pencil': return downPencil(e, p);
    case 'rect': case 'ellipse': case 'polygon': case 'star': case 'line': return downShape(e, p);
    case 'text': return downText(e, p);
    case 'zoom': drag = { type: 'zoombox', p0: p, sx: e.clientX, sy: e.clientY }; return;
    case 'artboard': drag = { type: 'artboard', p0: snapPt(p, null, e) }; return;
    case 'eyedropper': return downEyedropper(e, p);
    case 'gradient': return downGradient(e, p);
  }
}
export function onMove(e) {
  if (panning) {
    app.view.x = panning.vx + (e.clientX - panning.sx);
    app.view.y = panning.vy + (e.clientY - panning.sy);
    return;
  }
  const p = toWorld(e);
  if (drag) {
    moveDrag(e, p);
    return;
  }
  hoverEvt = e;
  if (!hoverRaf) hoverRaf = requestAnimationFrame(() => { hoverRaf = 0; if (hoverEvt && !drag) hover(hoverEvt, toWorld(hoverEvt)); });
}
let hoverRaf = 0, hoverEvt = null;
export function onUp(e) {
  ix.dragging = false;
  ix.tip = null;
  if (panning) {
    panning = null;
    ix.cursor = app.tool === 'hand' || ix.space ? 'grab' : 'default';
    return;
  }
  const p = toWorld(e);
  if (drag) {
    const d = drag;
    drag = null;
    endDrag(e, p, d);
  }
  ix.guides = []; ix.gaps = [];
}
export function onDblClick(e) {
  const p = toWorld(e);
  if (app.tool === 'pen' && penState) { finishPen(true); return; }
  if (app.tool === 'select') {
    const h = hitTest(app.doc, p.x, p.y, pxw(5), app.enter);
    if (h) {
      const t = h.target;
      if (t.type === 'group') { app.enter = t.id; app.sel = []; const h2 = hitTest(app.doc, p.x, p.y, pxw(5), app.enter); if (h2) app.sel = [h2.target.id]; }
      else if (t.type === 'text') { app.tool = 'text'; beginTextEdit(t.id); }
      else { app.tool = 'direct'; app.editId = t.id; app.sel = [t.id]; app.ptSel = []; }
    } else if (app.enter) { app.enter = null; app.sel = []; }
    return;
  }
  if (app.tool === 'direct' && app.editId) dblDirect(e, p);
}

function hover(e, p) {
  const t = app.tool;
  if (t === 'select' || t === 'direct') {
    const h = hitTest(app.doc, p.x, p.y, pxw(4), app.enter, t === 'direct');
    ix.hoverId = h ? h.target.id : null;
    ix.cursor = 'default';
    if (t === 'select') {
      const f = frameOfNodes(topSelected());
      if (f && !app.editText) {
        const hh = pickHandle(e, f);
        if (hh) ix.cursor = hh.cursor;
      }
    } else if (app.editId) {
      const hit = pickPoint(e, p);
      if (hit) ix.cursor = 'pointer';
    }
  } else if (t === 'pen') {
    ix.penCursor = p;
    if (penState) { const q = snapPt(p, null, e); ix.penCursor = q; }
    ix.cursor = 'crosshair';
  } else if (t === 'zoom') ix.cursor = e.altKey ? 'zoom-out' : 'zoom-in';
  else if (t === 'hand') ix.cursor = 'grab';
  else if (t === 'text') ix.cursor = 'text';
  else ix.cursor = 'crosshair';
}

function pickHandle(e, f) {
  const sx = e.clientX - ix.rect.left, sy = e.clientY - ix.rect.top;
  const near = (wx, wy, r) => { const [x, y] = toScreen(wx, wy); return Math.hypot(x - sx, y - sy) <= r; };
  // rect corner radius widget
  const s = f.single;
  if (s && s.type === 'rect' && f.w * app.view.z > 60 && f.h * app.view.z > 60) {
    const rpos = radiusHandlePos(f);
    if (near(rpos[0], rpos[1], 6)) return { kind: 'radius', cursor: 'pointer' };
  }
  for (const h of HANDLES) {
    const [wx, wy] = handlePos(f, h);
    if (near(wx, wy, 7)) return { kind: 'resize', h, cursor: resizeCursor(h.id, f.rot) };
  }
  // rotate zone near corners
  for (const h of HANDLES.filter((x) => x.hx && x.hy)) {
    const [wx, wy] = handlePos(f, h);
    const [x, y] = toScreen(wx, wy);
    const d = Math.hypot(x - sx, y - sy);
    if (d > 7 && d <= 20) {
      // outside the box
      const lp = rot2(...[(e.clientX - ix.rect.left - app.view.x) / app.view.z - f.cx, (e.clientY - ix.rect.top - app.view.y) / app.view.z - f.cy], -f.rot);
      if (Math.abs(lp[0]) > f.w / 2 || Math.abs(lp[1]) > f.h / 2) return { kind: 'rotate', h, cursor: 'alias' };
    }
  }
  const g = pickGradHandle(e);
  if (g) return { kind: 'grad', which: g, cursor: 'move' };
  return null;
}
export function radiusHandlePos(f) {
  const s = f.single;
  const r = s.r || 0;
  const [dx, dy] = rot2(-f.w / 2 + 14 / app.view.z + r, -f.h / 2 + 14 / app.view.z, f.rot);
  return [f.cx + dx, f.cy + dy];
}

/* ---------- gradient handles ---------- */
function gradFrame(n) {
  if (!n || n.type === 'group') return null;
  const f = frameOfNodes([n]);
  if (!f) return null;
  if (f.single && (f.single.type === 'text' || f.single.type === 'path')) {
    const b = getBounds(n);
    return { cx: b.x + b.w / 2, cy: b.y + b.h / 2, w: b.w, h: b.h, rot: 0 };
  }
  return f;
}
const uvToWorld = (f, u, v) => {
  const [dx, dy] = rot2((u - 0.5) * f.w, (v - 0.5) * f.h, f.rot);
  return [f.cx + dx, f.cy + dy];
};
const worldToUv = (f, x, y) => {
  const [lx, ly] = rot2(x - f.cx, y - f.cy, -f.rot);
  return [lx / (f.w || 1) + 0.5, ly / (f.h || 1) + 0.5];
};
export function gradHandles() {
  if (app.sel.length !== 1 || app.tool === 'pen') return null;
  const n = node(app.sel[0]);
  if (!n || n.type === 'group' || !n.fill || n.fill.t === 'solid') return null;
  const f = gradFrame(n);
  if (!f) return null;
  const g = n.fill;
  if (g.t === 'linear') {
    return { f, kind: 'linear', pts: [{ id: 'a', xy: uvToWorld(f, g.x1, g.y1) }, { id: 'b', xy: uvToWorld(f, g.x2, g.y2) }], stops: g.stops };
  }
  return { f, kind: 'radial', pts: [{ id: 'c', xy: uvToWorld(f, g.cx, g.cy) }, { id: 'r', xy: uvToWorld(f, g.cx + g.r, g.cy) }], stops: g.stops };
}
function pickGradHandle(e) {
  const gh = gradHandles();
  if (!gh) return null;
  const sx = e.clientX - ix.rect.left, sy = e.clientY - ix.rect.top;
  for (const pt of gh.pts) {
    const [x, y] = toScreen(...pt.xy);
    if (Math.hypot(x - sx, y - sy) <= 8) return pt.id;
  }
  return null;
}

/* ---------- SELECT tool ---------- */
function downSelect(e, p) {
  const nodes = topSelected();
  const f = frameOfNodes(nodes);
  if (f && !app.editText) {
    const hh = pickHandle(e, f);
    if (hh) {
      const origs = snapshotSel();
      if (hh.kind === 'resize') { drag = { type: 'resize', h: hh.h, f, origs, targets: targetsFor(app.sel) }; return; }
      if (hh.kind === 'rotate') { drag = { type: 'rotate', f, origs, a0: Math.atan2(p.y - f.cy, p.x - f.cx) }; return; }
      if (hh.kind === 'radius') { drag = { type: 'radius', f, n: f.single, orig: clone(f.single) }; return; }
      if (hh.kind === 'grad') { drag = { type: 'grad', which: hh.which, id: f.single?.id || app.sel[0], f: gradFrame(node(app.sel[0])) }; return; }
    }
  }
  const h = hitTest(app.doc, p.x, p.y, pxw(4), app.enter);
  if (h) {
    const id = h.target.id;
    if (e.shiftKey) {
      if (app.sel.includes(id)) { app.sel = app.sel.filter((s) => s !== id); drag = null; return; }
      app.sel = [...app.sel, id];
    } else if (!app.sel.includes(id)) app.sel = [id];
    app.editId = null;
    const exclude = [...app.sel];
    drag = { type: 'move', p0: p, origs: snapshotSel(), moved: false, dup: false, clickId: id, shift: e.shiftKey, targets: null, exclude };
    if (h.target.type !== 'group') { const l = findNode(app.doc, id)?.layer; if (l) app.layer = l.id; }
    return;
  }
  // marquee
  if (!e.shiftKey) { app.sel = []; app.editId = null; }
  drag = { type: 'marquee', p0: p, base: e.shiftKey ? [...app.sel] : [] };
}

function nodesInRect(r, deep = false) {
  const ids = [];
  const visit = (children, top) => {
    for (const n of children) {
      if (n.visible === false || n.locked) continue;
      if (n.type === 'group' && deep) { visit(n.children, false); continue; }
      const b = getBounds(n);
      if (rectsIntersect(b, r)) ids.push(n.id);
    }
  };
  if (app.enter) { const f = findNode(app.doc, app.enter); if (f) visit(f.node.children); }
  else for (const l of app.doc.layers) if (l.visible !== false && !l.locked) visit(l.children);
  return ids;
}

/* ---------- drag dispatcher ---------- */
function moveDrag(e, p) {
  const d = drag;
  switch (d.type) {
    case 'marquee': {
      const r = { x: Math.min(d.p0.x, p.x), y: Math.min(d.p0.y, p.y), w: Math.abs(p.x - d.p0.x), h: Math.abs(p.y - d.p0.y) };
      ix.marquee = r;
      if (app.tool === 'select') app.sel = [...new Set([...d.base, ...nodesInRect(r)])];
      return;
    }
    case 'move': return moveMove(e, p, d);
    case 'resize': return moveResize(e, p, d);
    case 'rotate': return moveRotate(e, p, d);
    case 'radius': {
      const [lx] = rot2(p.x - d.f.cx, p.y - d.f.cy, -d.f.rot);
      const r = Math.max(0, Math.min(Math.min(d.f.w, d.f.h) / 2, lx + d.f.w / 2 - 14 / app.view.z));
      const n = node(d.n.id);
      if (n) n.r = Math.round(r * 10) / 10;
      return;
    }
    case 'grad': return moveGrad(e, p, d);
    case 'gradnew': return moveGradNew(e, p, d);
    case 'zoombox': ix.marquee = { x: Math.min(d.p0.x, p.x), y: Math.min(d.p0.y, p.y), w: Math.abs(p.x - d.p0.x), h: Math.abs(p.y - d.p0.y) }; return;
    case 'artboard': {
      const q = snapPt(p, null, e);
      ix.marquee = { x: Math.min(d.p0.x, q.x), y: Math.min(d.p0.y, q.y), w: Math.abs(q.x - d.p0.x), h: Math.abs(q.y - d.p0.y), ab: true };
      return;
    }
    case 'shape': return moveShape(e, p, d);
    case 'pencil': return movePencil(e, p);
    case 'pen': return movePen(e, p, d);
    case 'anchor': return moveAnchor(e, p, d);
    case 'handle': return moveHandle(e, p, d);
    case 'seg': return moveSeg(e, p, d);
    case 'ptmarquee': {
      const r = { x: Math.min(d.p0.x, p.x), y: Math.min(d.p0.y, p.y), w: Math.abs(p.x - d.p0.x), h: Math.abs(p.y - d.p0.y) };
      ix.marquee = r;
      const subs = editSubs(node(app.editId)) || [];
      const keys = [];
      subs.forEach((s, si) => s.pts.forEach((pt, i) => { if (pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h) keys.push(key(si, i)); }));
      app.ptSel = [...new Set([...d.base, ...keys])];
      return;
    }
  }
}
function endDrag(e, p, d) {
  ix.marquee = null;
  switch (d.type) {
    case 'move':
      if (!d.moved) {
        if (!d.shift && app.sel.length > 1 && d.clickId) app.sel = [d.clickId];
      } else commit();
      break;
    case 'resize': case 'rotate': case 'radius': case 'grad': commit(); break;
    case 'gradnew': if (d.moved) commit(); break;
    case 'marquee': break;
    case 'zoombox': {
      const w = Math.abs(p.x - d.p0.x), h = Math.abs(p.y - d.p0.y);
      if (w * app.view.z < 6 && h * app.view.z < 6) {
        zoomAt(app.view.z * (e.altKey ? 0.5 : 2), e.clientX - ix.rect.left, e.clientY - ix.rect.top);
      } else zoomToRect({ x: Math.min(d.p0.x, p.x), y: Math.min(d.p0.y, p.y), w, h }, 20);
      break;
    }
    case 'artboard': {
      const q = snapPt(p, null, e);
      const w = Math.abs(q.x - d.p0.x), h = Math.abs(q.y - d.p0.y);
      if (w > 8 && h > 8) {
        const ab = { id: 'a' + Math.random().toString(36).slice(2, 8), name: `Artboard ${app.doc.artboards.length + 1}`, x: Math.round(Math.min(d.p0.x, q.x)), y: Math.round(Math.min(d.p0.y, q.y)), w: Math.round(w), h: Math.round(h), bg: '#ffffff' };
        app.doc.artboards.push(ab);
        commit();
        app.tool = 'select';
      }
      break;
    }
    case 'shape': endShape(e, p, d); break;
    case 'pencil': endPencil(e, p); break;
    case 'pen': if (penState) penState.drawing = false; break;
    case 'anchor': case 'handle': case 'seg':
      if (d.moved) commit();
      else if (d.type === 'seg') app.ptSel = [key(d.si, d.i), key(d.si, (d.i + 1) % (editSubs(node(app.editId))?.[d.si]?.pts.length || 1))];
      break;
    case 'ptmarquee': break;
  }
  ix.guides = []; ix.gaps = [];
}

/* ---------- move ---------- */
function moveMove(e, p, d) {
  let dx = p.x - d.p0.x, dy = p.y - d.p0.y;
  if (!d.moved) {
    if (Math.hypot(dx, dy) * app.view.z < 3) return;
    d.moved = true;
    if (e.altKey && !d.dup) {
      // alt-drag: leave originals, drag copies
      d.dup = true;
      const ids = [];
      for (const o of d.origs) {
        const f = findNode(app.doc, o.id);
        const c = cloneNode(o.orig);
        c.name = o.orig.name;
        f.arr.splice(f.index + 1, 0, c);
        ids.push(c.id);
      }
      app.sel = ids;
      d.origs = ids.map((id) => ({ id, orig: clone(node(id)) }));
    }
    d.exclude = d.origs.map((o) => o.id);
    d.targets = targetsFor(d.exclude);
    d.box = getBoundsOf(d.origs.map((o) => o.orig));
  }
  if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
  if (d.box && !e.ctrlKey) {
    const moved = { x: d.box.x + dx, y: d.box.y + dy, w: d.box.w, h: d.box.h };
    if (app.opts.smartGuides) {
      const s = snapBox(moved, d.targets, snapTol(), { xOnly: e.shiftKey && dy === 0, yOnly: e.shiftKey && dx === 0 });
      dx += s.dx; dy += s.dy;
      ix.guides = s.guides;
      ix.gaps = s.gaps || [];
    } else ix.guides = [];
    if (app.opts.snapGrid) {
      const g = app.opts.gridSize;
      dx = Math.round((d.box.x + dx) / g) * g - d.box.x;
      dy = Math.round((d.box.y + dy) / g) * g - d.box.y;
    }
  } else { ix.guides = []; ix.gaps = []; }
  applyToOrigs(d.origs, mTranslate(dx, dy));
}

function moveResize(e, p, d) {
  const { f, h } = d;
  const [lx, ly] = rot2(p.x - f.cx, p.y - f.cy, -f.rot);
  let q = { x: p.x, y: p.y };
  if (f.rot === 0 && app.opts.smartGuides && !e.ctrlKey) {
    q = snapPt(p, d.targets, e);
  } else ix.guides = [];
  const [qx, qy] = rot2(q.x - f.cx, q.y - f.cy, -f.rot);
  void lx; void ly;
  let ax = -h.hx * f.w / 2, ay = -h.hy * f.h / 2;
  if (e.altKey) { ax = 0; ay = 0; }
  let sx = 1, sy = 1;
  if (h.hx) sx = ((qx - ax) * h.hx) / (e.altKey ? f.w / 2 : f.w);
  if (h.hy) sy = ((qy - ay) * h.hy) / (e.altKey ? f.h / 2 : f.h);
  if (e.shiftKey || (f.single && f.single.type === 'text')) {
    if (h.hx && h.hy) { const s = Math.max(Math.abs(sx), Math.abs(sy)); sx = Math.sign(sx || 1) * s; sy = Math.sign(sy || 1) * s; }
    else if (h.hx) sy = Math.abs(sx) * Math.sign(sy || 1);
    else if (h.hy) sx = Math.abs(sy) * Math.sign(sx || 1);
  }
  if (Math.abs(sx) < 0.001) sx = 0.001 * (Math.sign(sx) || 1);
  if (Math.abs(sy) < 0.001) sy = 0.001 * (Math.sign(sy) || 1);
  const [adx, ady] = rot2(ax, ay, f.rot);
  const aw = [f.cx + adx, f.cy + ady];
  const m = mMul(mTranslate(aw[0], aw[1]), mMul(mRotate(f.rot), mMul(mScale(sx, sy), mMul(mRotate(-f.rot), mTranslate(-aw[0], -aw[1])))));
  applyToOrigs(d.origs, m);
}
function moveRotate(e, p, d) {
  const { f } = d;
  let delta = deg(Math.atan2(p.y - f.cy, p.x - f.cx) - d.a0);
  if (e.shiftKey) delta = Math.round((f.rot + delta) / 15) * 15 - f.rot;
  applyToOrigs(d.origs, mRotate(delta, f.cx, f.cy));
  ix.tip = { x: e.clientX - ix.rect.left + 14, y: e.clientY - ix.rect.top + 14, text: `${Math.round(((f.rot + delta) % 360 + 360) % 360)}°` };
}
function moveGrad(e, p, d) {
  const n = node(d.id);
  if (!n || !n.fill || !d.f) return;
  let [u, v] = worldToUv(d.f, p.x, p.y);
  if (e.shiftKey && n.fill.t === 'linear') {
    const other = d.which === 'a' ? [n.fill.x2, n.fill.y2] : [n.fill.x1, n.fill.y1];
    const dxw = (u - other[0]) * d.f.w, dyw = (v - other[1]) * d.f.h;
    const ang = Math.round(Math.atan2(dyw, dxw) / (Math.PI / 4)) * (Math.PI / 4), len = Math.hypot(dxw, dyw);
    u = other[0] + (Math.cos(ang) * len) / d.f.w; v = other[1] + (Math.sin(ang) * len) / d.f.h;
  }
  const g = n.fill;
  if (d.which === 'a') { g.x1 = u; g.y1 = v; }
  else if (d.which === 'b') { g.x2 = u; g.y2 = v; }
  else if (d.which === 'c') { const dx = u - g.cx, dy = v - g.cy; g.cx = u; g.cy = v; g.fx = (g.fx ?? g.cx) + dx; g.fy = (g.fy ?? g.cy) + dy; }
  else if (d.which === 'r') g.r = Math.max(0.01, Math.hypot(u - g.cx, ((v - g.cy) * d.f.h) / (d.f.w || 1)));
}

/* ---------- SHAPE tools ---------- */
function downShape(e, p) {
  const t = app.tool;
  const q = snapPt(p, targetsFor([]), e);
  drag = { type: 'shape', t, p0: q, id: null, moved: false };
}
function moveShape(e, p, d) {
  let q = snapPt(p, d.targets || (d.targets = targetsFor([])), e);
  if (!d.moved && Math.hypot(q.x - d.p0.x, q.y - d.p0.y) * app.view.z < 3) return;
  d.moved = true;
  const t = d.t;
  let x0 = d.p0.x, y0 = d.p0.y, x1 = q.x, y1 = q.y;
  if (!d.id) {
    const st = newStyle();
    let n;
    if (t === 'rect') n = mkNode('rect', { r: app.opts.rectRadius, ...st });
    else if (t === 'ellipse') n = mkNode('ellipse', st);
    else if (t === 'polygon') n = mkNode('polygon', { sides: app.opts.polySides, ...st });
    else if (t === 'star') n = mkNode('star', { points: app.opts.starPoints, inner: app.opts.starInner, ...st });
    else n = mkNode('path', { subs: [{ closed: false, pts: [P(x0, y0), P(x1, y1)] }], fill: null, stroke: defaultStroke() });
    n.name = ({ rect: 'Rectangle', ellipse: 'Ellipse', polygon: 'Polygon', star: 'Star', line: 'Line' })[t] + ' ' + (app.doc.layers.reduce((s, l) => s + l.children.length, 0) + 1);
    addNode(n);
    d.id = n.id;
  }
  const n = node(d.id);
  if (!n) return;
  if (t === 'line') {
    if (e.shiftKey) { const a = Math.round(Math.atan2(y1 - y0, x1 - x0) / (Math.PI / 4)) * (Math.PI / 4), l = Math.hypot(x1 - x0, y1 - y0); x1 = x0 + Math.cos(a) * l; y1 = y0 + Math.sin(a) * l; }
    n.subs[0].pts[1].x = x1; n.subs[0].pts[1].y = y1;
    return;
  }
  if (t === 'polygon' || t === 'star') {
    const r = Math.hypot(x1 - x0, y1 - y0);
    let a = deg(Math.atan2(y1 - y0, x1 - x0)) + 90;
    if (e.shiftKey) a = Math.round(a / 15) * 15;
    n.x = x0 - r; n.y = y0 - r; n.w = r * 2; n.h = r * 2; n.rot = a;
    return;
  }
  let w = x1 - x0, h = y1 - y0;
  if (e.shiftKey) { const s = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * s; h = Math.sign(h || 1) * s; x1 = x0 + w; y1 = y0 + h; }
  if (e.altKey) { n.x = x0 - Math.abs(w); n.y = y0 - Math.abs(h); n.w = Math.abs(w) * 2; n.h = Math.abs(h) * 2; }
  else { n.x = Math.min(x0, x1); n.y = Math.min(y0, y1); n.w = Math.abs(w); n.h = Math.abs(h); }
}
function endShape(e, p, d) {
  if (!d.moved) {
    // simple click: create a default sized shape centred on the click
    const t = d.t;
    const st = newStyle();
    const s = 120;
    let n;
    if (t === 'rect') n = mkNode('rect', { x: d.p0.x - s / 2, y: d.p0.y - s / 2, w: s, h: s, r: app.opts.rectRadius, ...st });
    else if (t === 'ellipse') n = mkNode('ellipse', { x: d.p0.x - s / 2, y: d.p0.y - s / 2, w: s, h: s, ...st });
    else if (t === 'polygon') n = mkNode('polygon', { x: d.p0.x - s / 2, y: d.p0.y - s / 2, w: s, h: s, sides: app.opts.polySides, ...st });
    else if (t === 'star') n = mkNode('star', { x: d.p0.x - s / 2, y: d.p0.y - s / 2, w: s, h: s, points: app.opts.starPoints, inner: app.opts.starInner, ...st });
    else return;
    addNode(n);
  }
  commit();
}

/* ---------- PEN tool ---------- */
export function penNode() { return penState ? node(penState.id) : null; }
function downPen(e, p) {
  if (penState && !node(penState.id)) penState = null;
  const targets = targetsFor(penState ? [penState.id] : []);
  const q = snapPt(p, targets, e);
  const tolPx = pxw(7);
  if (!penState) {
    // pen over a selected path: add / continue
    const sn = app.sel.length === 1 ? node(app.sel[0]) : null;
    if (sn && sn.type === 'path') {
      const subs = sn.subs;
      for (let si = 0; si < subs.length; si++) {
        const s = subs[si];
        if (!s.closed && s.pts.length > 1) {
          const first = s.pts[0], last = s.pts[s.pts.length - 1];
          if (Math.hypot(last.x - p.x, last.y - p.y) < tolPx) { penState = { id: sn.id, si, drawing: true, targets }; app.editId = sn.id; return; }
          if (Math.hypot(first.x - p.x, first.y - p.y) < tolPx) {
            s.pts.reverse();
            for (const pt of s.pts) { [pt.ix, pt.ox] = [pt.ox, pt.ix]; [pt.iy, pt.oy] = [pt.oy, pt.iy]; }
            penState = { id: sn.id, si, drawing: true, targets }; app.editId = sn.id; return;
          }
        }
        for (let i = 0; i < segCount(s); i++) {
          const b = segBez(s, i);
          const r = bezNearest(b, p.x, p.y);
          if (Math.sqrt(r.d2) < tolPx) {
            insertPointAt(s, i, r.t);
            commit();
            app.editId = sn.id; app.ptSel = [key(si, i + 1)];
            return;
          }
        }
      }
    }
    const st = defaultStroke();
    const n = mkNode('path', { subs: [{ closed: false, pts: [] }], fill: null, stroke: st });
    n.name = 'Path ' + (app.doc.layers.reduce((s, l) => s + l.children.length, 0) + 1);
    addNode(n);
    penState = { id: n.id, si: 0, drawing: true, targets };
    app.editId = n.id;
    startPenPoint(q, false);
    return;
  }
  penState.targets = targets;
  const n = node(penState.id);
  const s = n.subs[penState.si];
  if (s.pts.length > 2) {
    const f = s.pts[0];
    if (Math.hypot(f.x - p.x, f.y - p.y) < tolPx) {
      s.closed = true;
      // dragging at the closing point sets the first point's handles
      drag = { type: 'pen', closing: true, idx: 0, q: { x: f.x, y: f.y } };
      penState.drawing = true;
      return;
    }
  }
  startPenPoint(q, false);
}
function startPenPoint(q, continuing) {
  const n = node(penState.id);
  const s = n.subs[penState.si];
  if (!continuing || true) s.pts.push(P(q.x, q.y));
  drag = { type: 'pen', idx: s.pts.length - 1, q };
  ix.penCursor = q;
}
function movePen(e, p, d) {
  const n = node(penState?.id);
  if (!n) return;
  const s = n.subs[penState.si];
  const pt = s.pts[d.idx];
  if (!pt) return;
  let ox = p.x - pt.x, oy = p.y - pt.y;
  if (Math.hypot(ox, oy) * app.view.z < 3 && !d.moved) return;
  d.moved = true;
  if (e.shiftKey) { const a = Math.round(Math.atan2(oy, ox) / (Math.PI / 4)) * (Math.PI / 4), l = Math.hypot(ox, oy); ox = Math.cos(a) * l; oy = Math.sin(a) * l; }
  pt.ox = ox; pt.oy = oy;
  if (!e.altKey) { pt.ix = -ox; pt.iy = -oy; }
  if (d.closing) { pt.ix = -ox; pt.iy = -oy; }
}
export function finishPen(fromDbl = false) {
  if (!penState) return;
  const st = penState;
  penState = null;
  drag = null;
  ix.penCursor = null;
  const n = node(st.id);
  if (!n) return;
  const s = n.subs[st.si];
  if (fromDbl && s.pts.length > 1) {
    const a = s.pts[s.pts.length - 1], b = s.pts[s.pts.length - 2];
    if (Math.hypot(a.x - b.x, a.y - b.y) < 4 / app.view.z && !s.closed) s.pts.pop();
  }
  if (s.pts.length < 2) { removeIds([st.id]); return; }
  commit();
  app.editId = n.id;
}
export function penBackspace() {
  if (!penState) return false;
  const n = node(penState.id);
  const s = n?.subs[penState.si];
  if (s && s.pts.length > 0) {
    s.pts.pop();
    if (!s.pts.length) { removeIds([penState.id]); penState = null; }
    return true;
  }
  return false;
}
export const penActive = () => !!penState;

/* ---------- PENCIL tool ---------- */
function downPencil(e, p) {
  pencilPts = [[p.x, p.y]];
  drag = { type: 'pencil' };
  ix.preview = { d: `M${p.x} ${p.y}` };
}
function movePencil(e, p) {
  const last = pencilPts[pencilPts.length - 1];
  if (Math.hypot(last[0] - p.x, last[1] - p.y) * app.view.z < 2) return;
  pencilPts.push([p.x, p.y]);
  ix.preview = { d: 'M' + pencilPts.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') };
}
function endPencil(e, p) {
  ix.preview = null;
  const pts = pencilPts;
  pencilPts = null;
  if (!pts || pts.length < 3) return;
  const smooth = app.opts.pencilSmooth; // 0..100
  const tol = (0.4 + (smooth / 100) * 9) / app.view.z;
  // light pre-filter (moving average) when smoothing is high
  let src = pts;
  if (smooth > 40) {
    src = pts.map((q, i) => {
      if (i === 0 || i === pts.length - 1) return q;
      const a = pts[i - 1], b = pts[i + 1];
      return [(a[0] + q[0] * 2 + b[0]) / 4, (a[1] + q[1] * 2 + b[1]) / 4];
    });
  }
  const first = pts[0], last = pts[pts.length - 1];
  const closed = pts.length > 8 && Math.hypot(first[0] - last[0], first[1] - last[1]) * app.view.z < 12;
  const sub = simplifyPoints(closed ? src.slice(0, -1) : src, tol, closed);
  const n = mkNode('path', { subs: [sub], fill: closed ? clone(app.cur.fill) : null, stroke: defaultStroke() });
  n.name = 'Pencil ' + (app.doc.layers.reduce((s, l) => s + l.children.length, 0) + 1);
  addNode(n);
  commit();
}

/* ---------- TEXT tool ---------- */
function downText(e, p) {
  const h = hitTest(app.doc, p.x, p.y, pxw(4), app.enter, true);
  if (h && h.leaf.type === 'text') { beginTextEdit(h.leaf.id); return; }
  if (app.editText) endTextEdit();
  const st = newStyle();
  const n = mkNode('text', {
    x: p.x, y: p.y, text: '', size: 48, font: 'Inter', weight: 400, fill: app.cur.fill ? clone(app.cur.fill) : solid('#14202b'),
    stroke: null,
  });
  if (n.fill && n.fill.t === 'solid' && st.fill === null) n.fill = solid('#14202b');
  addNode(n);
  beginTextEdit(n.id);
}

/* ---------- GRADIENT tool ---------- */
function downGradient(e, p) {
  const gh = pickGradHandle(e);
  if (gh && app.sel.length === 1) { drag = { type: 'grad', which: gh, id: app.sel[0], f: gradFrame(node(app.sel[0])) }; return; }
  let n = app.sel.length === 1 ? node(app.sel[0]) : null;
  if (!n || n.type === 'group') {
    const h = hitTest(app.doc, p.x, p.y, pxw(4), app.enter, true);
    if (!h) return;
    n = h.leaf;
    app.sel = [n.id];
  }
  drag = { type: 'gradnew', id: n.id, p0: p, f: gradFrame(n), moved: false };
}
function moveGradNew(e, p, d) {
  const n = node(d.id);
  if (!n || !d.f) return;
  if (!d.moved && Math.hypot(p.x - d.p0.x, p.y - d.p0.y) * app.view.z < 4) return;
  d.moved = true;
  const [u0, v0] = worldToUv(d.f, d.p0.x, d.p0.y);
  let [u1, v1] = worldToUv(d.f, p.x, p.y);
  if (e.shiftKey) {
    const dxw = (u1 - u0) * d.f.w, dyw = (v1 - v0) * d.f.h;
    const ang = Math.round(Math.atan2(dyw, dxw) / (Math.PI / 4)) * (Math.PI / 4), len = Math.hypot(dxw, dyw);
    u1 = u0 + (Math.cos(ang) * len) / d.f.w; v1 = v0 + (Math.sin(ang) * len) / d.f.h;
  }
  const f = n.fill;
  if (!f || f.t === 'solid') {
    const c = f ? f.c : '#4aa3ff';
    n.fill = { t: 'linear', stops: [{ o: 0, c, a: 1 }, { o: 1, c: '#ffffff', a: 1 }], x1: u0, y1: v0, x2: u1, y2: v1 };
    app.cur.fill = clone(n.fill);
  } else if (f.t === 'linear') { f.x1 = u0; f.y1 = v0; f.x2 = u1; f.y2 = v1; }
  else { f.cx = u0; f.cy = v0; f.fx = u0; f.fy = v0; f.r = Math.max(0.02, Math.hypot(u1 - u0, ((v1 - v0) * d.f.h) / (d.f.w || 1))); }
}

/* ---------- EYEDROPPER ---------- */
function downEyedropper(e, p) {
  const h = hitTest(app.doc, p.x, p.y, pxw(4), app.enter, true);
  if (!h) return;
  const src = h.leaf;
  app.cur.fill = clone(src.fill ?? null);
  app.cur.stroke = clone(src.stroke ?? null);
  for (const n of selNodes()) {
    if (n.type === 'group') continue;
    n.fill = clone(src.fill ?? null);
    n.stroke = clone(src.stroke ?? null);
    if (n.type === 'text' && src.type === 'text') { n.font = src.font; n.size = src.size; n.weight = src.weight; n.italic = src.italic; }
  }
  commit();
  toast('Picked appearance from ' + src.name, 'info', 1800);
}

/* ---------- DIRECT select ---------- */
function pickPoint(e, p) {
  // returns {kind:'anchor'|'handle', si, i, which}
  const n = node(app.editId);
  const subs = editSubs(n);
  if (!subs) return null;
  const sx = e.clientX - ix.rect.left, sy = e.clientY - ix.rect.top;
  const near = (x, y, r) => { const [a, b] = toScreen(x, y); return Math.hypot(a - sx, b - sy) <= r; };
  // handles of selected points first
  for (const k of app.ptSel) {
    const [si, i] = parseKey(k);
    const pt = subs[si]?.pts[i];
    if (!pt) continue;
    if ((pt.ix || pt.iy) && near(pt.x + pt.ix, pt.y + pt.iy, 6)) return { kind: 'handle', si, i, which: 'in' };
    if ((pt.ox || pt.oy) && near(pt.x + pt.ox, pt.y + pt.oy, 6)) return { kind: 'handle', si, i, which: 'out' };
  }
  for (let si = subs.length - 1; si >= 0; si--) for (let i = subs[si].pts.length - 1; i >= 0; i--) {
    const pt = subs[si].pts[i];
    if (near(pt.x, pt.y, 7)) return { kind: 'anchor', si, i };
  }
  return null;
}
function pickSegment(p) {
  const n = node(app.editId);
  const subs = editSubs(n);
  if (!subs) return null;
  const tol = pxw(6);
  for (let si = 0; si < subs.length; si++) for (let i = 0; i < segCount(subs[si]); i++) {
    const r = bezNearest(segBez(subs[si], i), p.x, p.y);
    if (Math.sqrt(r.d2) < tol) return { si, i, t: r.t };
  }
  return null;
}
function downDirect(e, p) {
  // gradient handles
  const gh0 = pickGradHandle(e);
  if (gh0 && app.sel.length === 1) { drag = { type: 'grad', which: gh0, id: app.sel[0], f: gradFrame(node(app.sel[0])) }; return; }
  if (app.editId) {
    const hit = pickPoint(e, p);
    if (hit) {
      const f = findNode(app.doc, app.editId);
      if (!f) return;
      if (hit.kind === 'anchor') {
        const k = key(hit.si, hit.i);
        if (e.shiftKey) {
          app.ptSel = app.ptSel.includes(k) ? app.ptSel.filter((x) => x !== k) : [...app.ptSel, k];
          if (!app.ptSel.includes(k)) return;
        } else if (!app.ptSel.includes(k)) app.ptSel = [k];
        const pn = ensurePath(app.editId);
        const orig = cloneSubs(pn.subs);
        drag = { type: 'anchor', si: hit.si, i: hit.i, p0: p, orig, moved: false, targets: targetsFor([app.editId]), alt: e.altKey };
        if (e.altKey) {
          // alt-click converts: smooth <-> corner on click, handled on up if not moved
        }
        return;
      }
      if (hit.kind === 'handle') {
        const pn = ensurePath(app.editId);
        const pt = pn.subs[hit.si].pts[hit.i];
        drag = { type: 'handle', ...hit, orig: { ...pt }, moved: false };
        return;
      }
    }
    const seg = pickSegment(p);
    if (seg) {
      const pn = ensurePath(app.editId);
      drag = { type: 'seg', ...seg, p0: p, orig: cloneSubs(pn.subs), moved: false };
      app.ptSel = [key(seg.si, seg.i), key(seg.si, (seg.i + 1) % pn.subs[seg.si].pts.length)];
      return;
    }
  }
  const h = hitTest(app.doc, p.x, p.y, pxw(4), app.enter, true);
  if (h) {
    const id = h.leaf.id;
    app.sel = [id];
    app.editId = id;
    app.ptSel = [];
    const l = findNode(app.doc, id)?.layer; if (l) app.layer = l.id;
    // a drag right away moves the whole object
    drag = { type: 'move', p0: p, origs: snapshotSel(), moved: false, dup: false, clickId: id, shift: false, targets: null, exclude: [id] };
    return;
  }
  if (!e.shiftKey) { if (!app.editId) clearSel(); app.ptSel = []; }
  drag = { type: 'ptmarquee', p0: p, base: e.shiftKey ? [...app.ptSel] : [] };
  if (!app.editId) drag.type = 'marquee', drag.base = [];
}
function moveAnchor(e, p, d) {
  const n = node(app.editId);
  if (!n) return;
  let dx = p.x - d.p0.x, dy = p.y - d.p0.y;
  if (!d.moved && Math.hypot(dx, dy) * app.view.z < 3) return;
  d.moved = true;
  const anchor = d.orig[d.si].pts[d.i];
  if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
  let q = { x: anchor.x + dx, y: anchor.y + dy };
  if (app.opts.snapPoints && !e.ctrlKey) {
    const s = snapPt(q, d.targets, e);
    q = s;
  }
  dx = q.x - anchor.x; dy = q.y - anchor.y;
  for (const k of app.ptSel) {
    const [si, i] = parseKey(k);
    const o = d.orig[si]?.pts[i], pt = n.subs[si]?.pts[i];
    if (o && pt) { pt.x = o.x + dx; pt.y = o.y + dy; }
  }
}
function moveHandle(e, p, d) {
  const n = node(app.editId);
  if (!n) return;
  const pt = n.subs[d.si].pts[d.i];
  d.moved = true;
  let ox = p.x - pt.x, oy = p.y - pt.y;
  if (e.shiftKey) { const a = Math.round(Math.atan2(oy, ox) / (Math.PI / 4)) * (Math.PI / 4), l = Math.hypot(ox, oy); ox = Math.cos(a) * l; oy = Math.sin(a) * l; }
  const o = d.orig;
  if (d.which === 'out') {
    pt.ox = ox; pt.oy = oy;
    const smooth = (o.ix || o.iy) && collinear(o);
    if (!e.altKey && smooth) { const l = Math.hypot(o.ix, o.iy), m = Math.hypot(ox, oy) || 1; pt.ix = (-ox / m) * l; pt.iy = (-oy / m) * l; }
  } else {
    pt.ix = ox; pt.iy = oy;
    const smooth = (o.ox || o.oy) && collinear(o);
    if (!e.altKey && smooth) { const l = Math.hypot(o.ox, o.oy), m = Math.hypot(ox, oy) || 1; pt.ox = (-ox / m) * l; pt.oy = (-oy / m) * l; }
  }
}
function collinear(o) {
  const a = Math.hypot(o.ix, o.iy), b = Math.hypot(o.ox, o.oy);
  if (!a || !b) return false;
  const cross = (o.ix * o.oy - o.iy * o.ox) / (a * b);
  const dot = (o.ix * o.ox + o.iy * o.oy) / (a * b);
  return Math.abs(cross) < 0.05 && dot < 0;
}
export const isSmooth = collinear;
function moveSeg(e, p, d) {
  const n = node(app.editId);
  if (!n) return;
  let dx = p.x - d.p0.x, dy = p.y - d.p0.y;
  if (!d.moved && Math.hypot(dx, dy) * app.view.z < 3) return;
  d.moved = true;
  const t = Math.min(0.85, Math.max(0.15, d.t));
  const k = 1 / (3 * t * (1 - t));
  const s = n.subs[d.si], o = d.orig[d.si];
  const a = s.pts[d.i], b = s.pts[(d.i + 1) % s.pts.length];
  const oa = o.pts[d.i], ob = o.pts[(d.i + 1) % o.pts.length];
  // move both control points so the curve point at t follows the cursor
  a.ox = oa.ox + dx * k; a.oy = oa.oy + dy * k;
  b.ix = ob.ix + dx * k; b.iy = ob.iy + dy * k;
  // keep smooth neighbours collinear
  fixSmooth(s, o, d.i, 'out'); fixSmooth(s, o, (d.i + 1) % s.pts.length, 'in');
}
function fixSmooth(s, o, i, side) {
  const pt = s.pts[i], op = o.pts[i];
  if (!collinear(op)) return;
  if (side === 'out') { const l = Math.hypot(op.ix, op.iy), m = Math.hypot(pt.ox, pt.oy) || 1; pt.ix = (-pt.ox / m) * l; pt.iy = (-pt.oy / m) * l; }
  else { const l = Math.hypot(op.ox, op.oy), m = Math.hypot(pt.ix, pt.iy) || 1; pt.ox = (-pt.ix / m) * l; pt.oy = (-pt.iy / m) * l; }
}
function dblDirect(e, p) {
  const hit = pickPoint(e, p);
  const n = ensurePath(app.editId);
  if (!n) return;
  if (hit && hit.kind === 'anchor') {
    const s = n.subs[hit.si], pt = s.pts[hit.i];
    if (pt.ix || pt.iy || pt.ox || pt.oy) { pt.ix = pt.iy = pt.ox = pt.oy = 0; }
    else autoSmooth(s, hit.i);
    commit();
    return;
  }
  const seg = pickSegment(p);
  if (seg) {
    const idx = insertPointAt(n.subs[seg.si], seg.i, seg.t);
    app.ptSel = [key(seg.si, idx)];
    commit();
  }
}
export function deleteSelectedPoints() {
  const n = node(app.editId);
  if (!n || !app.ptSel.length) return false;
  const pn = ensurePath(app.editId);
  const bySub = new Map();
  for (const k of app.ptSel) { const [si, i] = parseKey(k); if (!bySub.has(si)) bySub.set(si, []); bySub.get(si).push(i); }
  for (const [si, idxs] of bySub) {
    idxs.sort((a, b) => b - a);
    for (const i of idxs) pn.subs[si].pts.splice(i, 1);
  }
  pn.subs = pn.subs.filter((s) => s.pts.length >= (s.closed ? 2 : 2) || (s.pts.length === 1 && false));
  app.ptSel = [];
  if (!pn.subs.length) { removeIds([pn.id]); app.editId = null; }
  commit();
  return true;
}
export function setSelectedPointsKind(kind) {
  const n = node(app.editId);
  if (!n) return;
  const pn = ensurePath(app.editId);
  for (const k of app.ptSel) {
    const [si, i] = parseKey(k);
    const s = pn.subs[si], pt = s?.pts[i];
    if (!pt) continue;
    if (kind === 'corner') pt.ix = pt.iy = pt.ox = pt.oy = 0;
    else autoSmooth(s, i);
  }
  commit();
}

export function cancelDrag() {
  drag = null; ix.marquee = null; ix.guides = []; ix.preview = null; pencilPts = null;
}
export function resetInteract() {
  drag = null; penState = null; pencilPts = null; ix.marquee = null; ix.guides = []; ix.preview = null; ix.penCursor = null;
}
export { subsBounds, bezPoint, flattenSub, pointInSubs, hitDeep, walkDoc, selBounds, containerArr, selectIds, zoomToRect };

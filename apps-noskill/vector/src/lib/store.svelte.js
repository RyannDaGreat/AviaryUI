// Application state, history and document actions.
import {
  mkDoc, mkLayer, mkNode, mkArtboard, findNode, findLayer, walkDoc, walk, getBounds, getBoundsOf, applyMatrix, cloneNode,
  toPathNode, alignNodes, distributeNodes, solid, mkStroke, resetNames, artboardOfPoint,
} from './model.js';
import { mMul, mTranslate, mScale, mRotate, nodeSubs, cloneSubs, unionRect, subsBounds } from './geom.js';
import { clone, uid } from './util.js';
import './text.js';
import { textToSubs } from './text.js';
import { booleanOp } from './boolean.js';

export const app = $state({
  doc: mkDoc(),
  sel: [],
  tool: 'select',
  view: { x: 0, y: 0, z: 1 },
  vp: { w: 1000, h: 700 },
  enter: null, // id of group being isolated
  layer: null, // active layer id
  editId: null, // path being node-edited
  ptSel: [], // selected anchor keys "s:i"
  editText: null,
  cur: { fill: solid('#4aa3ff'), stroke: null },
  opts: {
    polySides: 5, starPoints: 5, starInner: 0.5, rectRadius: 0, pencilSmooth: 50,
    smartGuides: true, snapGrid: false, gridSize: 10, showGrid: false, snapPoints: true, rulers: true, minimap: true,
    alignTo: 'auto', outline: false,
  },
  dialog: 'start',
  toasts: [],
  fileName: 'Untitled.pvec',
  fileHandle: null,
  dirty: false,
  canUndo: false,
  canRedo: false,
  rightTab: 'layers',
  hover: null,
  clipboardN: 0,
  rev: 0,
  openMenu: null,
  exportAb: null,
  secure: typeof window !== 'undefined' ? !!window.isSecureContext : true,
  fsa: typeof window !== 'undefined' ? typeof window.showSaveFilePicker === 'function' : false,
});
app.layer = app.doc.layers[0].id;

/* ---------------- toast ---------------- */
let toastId = 0;
export function toast(msg, kind = 'info', ms = 3800) {
  const id = ++toastId;
  app.toasts.push({ id, msg, kind });
  if (ms) setTimeout(() => { app.toasts = app.toasts.filter((t) => t.id !== id); }, ms);
  if (kind === 'error') console.error('[penguin-vector]', msg);
  return id;
}

/* ---------------- history ---------------- */
let stack = [];
let idx = -1;
let lastJson = '';
let autosaveTimer = null;
function sync() {
  app.canUndo = idx > 0;
  app.canRedo = idx < stack.length - 1;
}
export function resetHistory() {
  lastJson = JSON.stringify(app.doc);
  stack = [lastJson];
  idx = 0;
  sync();
}
export function commit() {
  const j = JSON.stringify(app.doc);
  if (j === lastJson) return false;
  stack.length = idx + 1;
  stack.push(j);
  if (stack.length > 70) stack.shift();
  idx = stack.length - 1;
  lastJson = j;
  app.dirty = true;
  app.rev++;
  sync();
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => autosave(j), 1200);
  return true;
}
function autosave(j) {
  try {
    if (j.length < 3_500_000) localStorage.setItem('pv-autosave', JSON.stringify({ name: app.fileName, doc: j, t: 'saved' }));
  } catch (e) { /* storage unavailable or full: ignore */ }
}
export function getAutosave() {
  try {
    const s = localStorage.getItem('pv-autosave');
    if (!s) return null;
    const o = JSON.parse(s);
    return { name: o.name, doc: JSON.parse(o.doc) };
  } catch (e) { return null; }
}
function restore(j) {
  app.doc = JSON.parse(j);
  lastJson = j;
  const ids = new Set();
  walkDoc(app.doc, (n) => { ids.add(n.id); });
  app.sel = app.sel.filter((i) => ids.has(i));
  if (app.editId && !ids.has(app.editId)) { app.editId = null; app.ptSel = []; }
  if (app.enter && !ids.has(app.enter)) app.enter = null;
  if (!findLayer(app.doc, app.layer)) app.layer = app.doc.layers[0]?.id || null;
  app.editText = null;
  app.dirty = true;
  app.rev++;
  sync();
}
export function undo() {
  if (idx > 0) { idx--; restore(stack[idx]); }
}
export function redo() {
  if (idx < stack.length - 1) { idx++; restore(stack[idx]); }
}
export function cancelPending() {
  // revert uncommitted live edits
  if (lastJson && JSON.stringify(app.doc) !== lastJson) restore(lastJson);
}

/* ---------------- document lifecycle ---------------- */
export function sanitizeDoc(d) {
  if (!d || !Array.isArray(d.artboards) || !Array.isArray(d.layers)) throw new Error('Not a Penguin Vector document');
  d.v = 1;
  d.name = d.name || 'Untitled';
  if (!d.artboards.length) d.artboards.push(mkArtboard('Artboard 1', 0, 0, 1000, 700));
  if (!d.layers.length) d.layers.push(mkLayer('Layer 1'));
  for (const l of d.layers) {
    l.id = l.id || uid('l'); l.type = 'layer'; l.children = l.children || [];
    if (l.visible === undefined) l.visible = true;
    if (l.locked === undefined) l.locked = false;
  }
  for (const a of d.artboards) a.id = a.id || uid('a');
  walkDoc(d, (n) => {
    n.id = n.id || uid('o');
    if (n.visible === undefined) n.visible = true;
    if (n.opacity === undefined) n.opacity = 1;
    if (n.type === 'group' && !n.children) n.children = [];
  });
  return d;
}
export function loadDoc(doc, name, { fit = true, handle = null } = {}) {
  doc = sanitizeDoc(doc);
  app.doc = doc;
  app.sel = []; app.enter = null; app.editId = null; app.ptSel = []; app.editText = null;
  app.layer = doc.layers[doc.layers.length - 1].id;
  app.fileName = name || (doc.name || 'Untitled') + '.pvec';
  app.fileHandle = handle;
  app.dirty = false;
  app.rev++;
  resetHistory();
  if (fit) setTimeout(() => fitAll(), 0);
}
export function newDocument(w = 1200, h = 800, name = 'Untitled') {
  resetNames();
  const d = mkDoc(name);
  d.artboards[0].w = w; d.artboards[0].h = h;
  loadDoc(d, name + '.pvec');
  app.dialog = null;
}

/* ---------------- lookups ---------------- */
export const node = (id) => findNode(app.doc, id)?.node || null;
export function selNodes() {
  const out = [];
  for (const id of app.sel) { const f = findNode(app.doc, id); if (f) out.push(f.node); }
  return out;
}
export function docOrder() {
  const order = new Map();
  let i = 0;
  walkDoc(app.doc, (n) => { order.set(n.id, i++); });
  return order;
}
// selected nodes sorted in paint order, dropping those whose ancestor is also selected
export function topSelected() {
  const ids = new Set(app.sel);
  const res = [];
  walkDoc(app.doc, (n, arr, parent) => {
    if (!ids.has(n.id)) return;
    let p = parent, skip = false;
    while (p && p.type !== 'layer') {
      if (ids.has(p.id)) { skip = true; break; }
      p = findNode(app.doc, p.id)?.parent;
    }
    if (!skip) res.push(n);
  });
  return res;
}
export function selectIds(ids, add = false) {
  app.sel = add ? [...new Set([...app.sel, ...ids])] : [...ids];
  if (app.editId && !app.sel.includes(app.editId)) { app.editId = null; app.ptSel = []; }
}
export function clearSel() { app.sel = []; app.editId = null; app.ptSel = []; }
export function selBounds() {
  const n = topSelected();
  return n.length ? getBoundsOf(n) : null;
}
export function containerArr() {
  if (app.enter) {
    const f = findNode(app.doc, app.enter);
    if (f && f.node.type === 'group') return f.node.children;
  }
  let l = findLayer(app.doc, app.layer);
  if (!l || l.locked || l.visible === false) l = app.doc.layers.find((x) => !x.locked && x.visible !== false);
  if (!l) { l = mkLayer('Layer ' + (app.doc.layers.length + 1)); app.doc.layers.push(l); l = app.doc.layers[app.doc.layers.length - 1]; }
  app.layer = l.id;
  return l.children;
}
export function addNode(n, select = true) {
  const arr = containerArr();
  arr.push(n);
  if (select) app.sel = [n.id];
  return findNode(app.doc, n.id)?.node;
}
export function replaceNode(id, nn) {
  const f = findNode(app.doc, id);
  if (f) f.arr[f.index] = nn;
}
export function removeIds(ids) {
  const set = new Set(ids);
  const kill = (arr) => {
    for (let i = arr.length - 1; i >= 0; i--) {
      if (set.has(arr[i].id)) arr.splice(i, 1);
      else if (arr[i].type === 'group') kill(arr[i].children);
    }
  };
  for (const l of app.doc.layers) kill(l.children);
  app.sel = app.sel.filter((i) => !set.has(i));
}
export function newStyle() {
  return { fill: clone(app.cur.fill), stroke: clone(app.cur.stroke) };
}
export function defaultStroke() {
  return clone(app.cur.stroke) || mkStroke('#14202b', 2, { cap: 'round', join: 'round' });
}

/* ---------------- editing actions ---------------- */
export function deleteSel() {
  const ids = [...app.sel];
  if (!ids.length) return;
  removeIds(ids);
  app.editId = null; app.ptSel = [];
  commit();
}
export function duplicateSel(offset = 12) {
  const nodes = topSelected();
  if (!nodes.length) return;
  const newIds = [];
  for (const n of nodes) {
    const f = findNode(app.doc, n.id);
    let c = cloneNode(n);
    if (offset) c = applyMatrix(c, mTranslate(offset, offset));
    c.name = n.name;
    f.arr.splice(f.index + 1, 0, c);
    newIds.push(c.id);
  }
  app.sel = newIds;
  commit();
}
let clipboard = null;
let pasteCount = 0;
export function copySel() {
  const nodes = topSelected();
  if (!nodes.length) return false;
  clipboard = nodes.map((n) => clone(n));
  pasteCount = 0;
  app.clipboardN = clipboard.length;
  return true;
}
export function cutSel() {
  if (copySel()) deleteSel();
}
export function pasteClip(inPlace = false) {
  if (!clipboard) { toast('Clipboard is empty. Copy something first (Ctrl+C).', 'info'); return; }
  pasteCount++;
  const ids = [];
  // paste near the view centre when the original is off-screen
  const b = getBoundsOf(clipboard);
  const vc = { x: (app.vp.w / 2 - app.view.x) / app.view.z, y: (app.vp.h / 2 - app.view.y) / app.view.z };
  let dx = 14 * pasteCount, dy = 14 * pasteCount;
  if (!inPlace && b) {
    const vis = { x: -app.view.x / app.view.z, y: -app.view.y / app.view.z, w: app.vp.w / app.view.z, h: app.vp.h / app.view.z };
    const inView = b.x < vis.x + vis.w && b.x + b.w > vis.x && b.y < vis.y + vis.h && b.y + b.h > vis.y;
    if (!inView) { dx = vc.x - (b.x + b.w / 2); dy = vc.y - (b.y + b.h / 2); }
  } else if (inPlace) { dx = 0; dy = 0; }
  const arr = containerArr();
  for (const n of clipboard) {
    let c = cloneNode(n);
    c = applyMatrix(c, mTranslate(dx, dy));
    arr.push(c);
    ids.push(c.id);
  }
  app.sel = ids;
  commit();
}
export function selectAll() {
  const arr = app.enter ? findNode(app.doc, app.enter)?.node.children || [] : app.doc.layers.filter((l) => l.visible !== false && !l.locked).flatMap((l) => l.children);
  app.sel = arr.filter((n) => n.visible !== false && !n.locked).map((n) => n.id);
}

export function groupSel() {
  const nodes = topSelected();
  if (nodes.length < 2) return;
  const top = findNode(app.doc, nodes[nodes.length - 1].id);
  const g = mkNode('group', { children: [] });
  top.arr.splice(top.index + 1, 0, g);
  const kids = [];
  for (const n of nodes) {
    const f = findNode(app.doc, n.id);
    const c = clone(f.arr[f.index]);
    f.arr.splice(f.arr.indexOf(f.node), 1);
    kids.push(c);
  }
  const gf = findNode(app.doc, g.id);
  gf.node.children = kids;
  app.sel = [g.id];
  commit();
}
export function ungroupSel() {
  const groups = topSelected().filter((n) => n.type === 'group');
  if (!groups.length) return;
  const ids = [];
  for (const g of groups) {
    const f = findNode(app.doc, g.id);
    const kids = clone(g.children);
    f.arr.splice(f.index, 1, ...kids);
    ids.push(...kids.map((k) => k.id));
  }
  app.sel = ids;
  commit();
}
export function arrange(mode) {
  const nodes = topSelected();
  if (!nodes.length) return;
  const order = mode === 'front' || mode === 'forward' ? [...nodes].reverse() : nodes;
  for (const n of order) {
    const f = findNode(app.doc, n.id);
    if (!f) continue;
    const { arr, index } = f;
    const item = clone(f.node);
    let to = index;
    if (mode === 'front') to = arr.length - 1;
    else if (mode === 'back') to = 0;
    else if (mode === 'forward') to = Math.min(arr.length - 1, index + 1);
    else if (mode === 'backward') to = Math.max(0, index - 1);
    if (to === index) continue;
    arr.splice(index, 1);
    arr.splice(to, 0, item);
  }
  commit();
}
export function setLocked(ids, v) {
  for (const id of ids) { const n = node(id); if (n) n.locked = v; }
  if (v) app.sel = app.sel.filter((i) => !ids.includes(i));
  commit();
}
export function setVisible(ids, v) {
  for (const id of ids) { const n = node(id); if (n) n.visible = v; }
  if (!v) app.sel = app.sel.filter((i) => !ids.includes(i));
  commit();
}
export function unlockAll() {
  walkDoc(app.doc, (n) => { n.locked = false; });
  for (const l of app.doc.layers) l.locked = false;
  commit();
}
export function showAll() {
  walkDoc(app.doc, (n) => { n.visible = true; });
  for (const l of app.doc.layers) l.visible = true;
  commit();
}

// Apply a matrix to every selected node
export function transformSel(m, doCommit = true) {
  for (const n of topSelected()) {
    const f = findNode(app.doc, n.id);
    const nn = applyMatrix(clone(f.node), m);
    f.arr[f.index] = nn;
  }
  if (doCommit) commit();
}
export function nudge(dx, dy) {
  transformSel(mTranslate(dx, dy), false);
  commit();
}
export function flipSel(axis) {
  const b = selBounds();
  if (!b) return;
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  transformSel(axis === 'h' ? [-1, 0, 0, 1, 2 * cx, 0] : [1, 0, 0, -1, 0, 2 * cy]);
}
export function rotateSel(deg) {
  const b = selBounds();
  if (!b) return;
  transformSel(mRotate(deg, b.x + b.w / 2, b.y + b.h / 2));
}
// set bounds from inspector fields
export function setSelBounds({ x, y, w, h }) {
  const b = selBounds();
  if (!b) return;
  const nx = x ?? b.x, ny = y ?? b.y;
  let nw = w ?? b.w, nh = h ?? b.h;
  nw = Math.max(0.01, nw); nh = Math.max(0.01, nh);
  const sx = b.w ? nw / b.w : 1, sy = b.h ? nh / b.h : 1;
  const m = mMul(mTranslate(nx, ny), mMul(mScale(sx, sy), mTranslate(-b.x, -b.y)));
  transformSel(m);
}

export function alignSel(mode) {
  const nodes = topSelected();
  if (!nodes.length) return;
  let ref;
  const b = getBoundsOf(nodes);
  const useArtboard = app.opts.alignTo === 'artboard' || (app.opts.alignTo === 'auto' && nodes.length === 1);
  if (useArtboard) {
    const ab = artboardOfPoint(app.doc, b.x + b.w / 2, b.y + b.h / 2) || app.doc.artboards[0];
    ref = ab;
  } else ref = b;
  for (const [n, dx, dy] of alignNodes(nodes, mode, ref)) {
    if (!dx && !dy) continue;
    const f = findNode(app.doc, n.id);
    f.arr[f.index] = applyMatrix(clone(f.node), mTranslate(dx, dy));
  }
  commit();
}
export function distributeSel(axis, mode) {
  const nodes = topSelected();
  for (const [n, dx, dy] of distributeNodes(nodes, axis, mode)) {
    const f = findNode(app.doc, n.id);
    f.arr[f.index] = applyMatrix(clone(f.node), mTranslate(dx, dy));
  }
  commit();
}

/* ---------------- path operations ---------------- */
export function doBoolean(op) {
  const nodes = topSelected().filter((n) => n.type !== 'text');
  const flat = [];
  const collect = (n) => { if (n.type === 'group') n.children.forEach(collect); else flat.push(n); };
  nodes.forEach(collect);
  if (flat.length < 2) { toast('Select two or more shapes for a boolean operation.', 'info'); return; }
  let res;
  try { res = booleanOp(flat, op); } catch (e) { toast('Boolean operation failed: ' + e.message, 'error'); return; }
  if (!res) return;
  if (res.empty) { toast('The result is empty (the shapes do not overlap).', 'info'); return; }
  const top = findNode(app.doc, nodes[nodes.length - 1].id);
  top.arr.splice(top.index + 1, 0, res);
  removeIds(nodes.map((n) => n.id));
  app.sel = [res.id];
  commit();
}
export function convertToPath() {
  for (const n of topSelected()) {
    const f = findNode(app.doc, n.id);
    if (f.node.type === 'group' || f.node.type === 'path') continue;
    if (f.node.type === 'text') continue;
    f.arr[f.index] = toPathNode(clone(f.node));
  }
  commit();
}
export function textToOutlines() {
  let did = false;
  for (const n of topSelected()) {
    const f = findNode(app.doc, n.id);
    if (f.node.type !== 'text') continue;
    const subs = textToSubs(clone(f.node));
    if (!subs.length) continue;
    const p = mkNode('path', { subs, rule: 'nonzero', fill: clone(f.node.fill), stroke: clone(f.node.stroke), name: 'Outlined: ' + String(f.node.text).slice(0, 18) });
    f.arr[f.index] = p;
    app.sel = app.sel.map((i) => (i === n.id ? p.id : i));
    did = true;
  }
  if (did) commit(); else toast('Select a text object to convert it to outlines.', 'info');
}
export function textOnPath() {
  const nodes = topSelected();
  const t = nodes.find((n) => n.type === 'text');
  const p = nodes.find((n) => n.type !== 'text' && n.type !== 'group' && nodeSubs(n));
  if (!t || !p) { toast('Select one text object and one path (or shape) to put text on a path.', 'info'); return; }
  const f = findNode(app.doc, t.id);
  f.node.tpath = clone(nodeSubs(p));
  f.node.offset = 0;
  f.node.rot = 0;
  removeIds([p.id]);
  app.sel = [t.id];
  commit();
}
export function releaseTextPath() {
  for (const n of topSelected()) {
    if (n.type === 'text' && n.tpath) {
      const p0 = n.tpath[0].pts[0];
      n.x = p0.x; n.y = p0.y; n.tpath = null;
    }
  }
  commit();
}
export function makeCompound() {
  const nodes = topSelected().filter((n) => n.type !== 'group' && n.type !== 'text');
  if (nodes.length < 2) { toast('Select two or more paths to make a compound path.', 'info'); return; }
  const subs = nodes.flatMap((n) => clone(nodeSubs(n)));
  const base = nodes[0];
  const p = mkNode('path', { subs, rule: 'evenodd', fill: clone(base.fill), stroke: clone(base.stroke), name: 'Compound Path' });
  const top = findNode(app.doc, nodes[nodes.length - 1].id);
  top.arr.splice(top.index + 1, 0, p);
  removeIds(nodes.map((n) => n.id));
  app.sel = [p.id];
  commit();
}
export function releaseCompound() {
  const ids = [];
  for (const n of topSelected()) {
    if (n.type !== 'path' || n.subs.length < 2) continue;
    const f = findNode(app.doc, n.id);
    const parts = n.subs.map((s, i) => mkNode('path', { subs: [clone(s)], fill: clone(n.fill), stroke: clone(n.stroke), rule: n.rule, name: `${n.name} ${i + 1}` }));
    f.arr.splice(f.index, 1, ...parts);
    ids.push(...parts.map((p) => p.id));
  }
  if (ids.length) { app.sel = ids; commit(); } else toast('Select a compound path (a path with several sub-paths).', 'info');
}
export function makeClip() {
  const nodes = topSelected();
  if (nodes.length < 2) { toast('Select two or more objects. The topmost one becomes the clipping mask.', 'info'); return; }
  groupSel();
  const g = node(app.sel[0]);
  if (g && g.type === 'group') { g.clip = true; g.name = 'Clip Group'; commit(); }
}
export function releaseClip() {
  const gs = topSelected().filter((n) => n.type === 'group' && n.clip);
  if (!gs.length) { toast('Select a clipping group first.', 'info'); return; }
  gs.forEach((g) => { g.clip = false; });
  ungroupSel();
}
export function reversePath() {
  for (const n of topSelected()) {
    if (n.type !== 'path') continue;
    for (const s of n.subs) {
      s.pts.reverse();
      for (const p of s.pts) { [p.ix, p.ox] = [p.ox, p.ix]; [p.iy, p.oy] = [p.oy, p.iy]; }
    }
  }
  commit();
}
export function joinOrClose() {
  let did = false;
  for (const n of topSelected()) {
    if (n.type !== 'path') continue;
    for (const s of n.subs) if (!s.closed && s.pts.length > 2) { s.closed = true; did = true; }
  }
  if (did) commit();
}

/* ---------------- appearance ---------------- */
export function setFill(paint, live = false) {
  app.cur.fill = clone(paint);
  for (const n of selNodes()) if (n.type !== 'group') n.fill = clone(paint);
  else setDeep(n, 'fill', paint);
  if (!live) commit();
}
export function setStroke(patch, live = false) {
  // patch: partial stroke props or null (remove)
  if (patch === null) { app.cur.stroke = null; } else {
    app.cur.stroke = { ...(app.cur.stroke || mkStroke('#14202b', 2)), ...clone(patch) };
  }
  for (const n of selNodes()) {
    if (n.type === 'group') { setDeep(n, 'stroke', patch, true); continue; }
    if (patch === null) n.stroke = null;
    else n.stroke = { ...(n.stroke || mkStroke(app.cur.stroke.paint, app.cur.stroke.w)), ...clone(patch) };
  }
  if (!live) commit();
}
function setDeep(g, key, val, isStroke = false) {
  for (const c of g.children) {
    if (c.type === 'group') setDeep(c, key, val, isStroke);
    else if (isStroke) {
      if (val === null) c.stroke = null; else c.stroke = { ...(c.stroke || mkStroke('#000000', 1)), ...clone(val) };
    } else c[key] = clone(val);
  }
}
export function setProp(key, val, live = false) {
  for (const n of selNodes()) {
    n[key] = val;
  }
  if (!live) commit();
}
export function setNodeProp(id, key, val) {
  const n = node(id);
  if (n) n[key] = val;
}

/* ---------------- layers & artboards ---------------- */
export function addLayer() {
  const l = mkLayer('Layer ' + (app.doc.layers.length + 1));
  app.doc.layers.push(l);
  app.layer = l.id;
  commit();
}
export function deleteLayer(id) {
  if (app.doc.layers.length < 2) { toast('A document needs at least one layer.', 'info'); return; }
  const i = app.doc.layers.findIndex((l) => l.id === id);
  if (i < 0) return;
  const ids = new Set();
  walk(app.doc.layers[i].children, (n) => { ids.add(n.id); });
  app.doc.layers.splice(i, 1);
  app.sel = app.sel.filter((s) => !ids.has(s));
  if (app.layer === id) app.layer = app.doc.layers[Math.min(i, app.doc.layers.length - 1)].id;
  commit();
}
export function moveLayer(id, dir) {
  const i = app.doc.layers.findIndex((l) => l.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= app.doc.layers.length) return;
  const l = clone(app.doc.layers[i]);
  app.doc.layers.splice(i, 1);
  app.doc.layers.splice(j, 0, l);
  commit();
}
// move node to target position. pos: 'before' | 'after' | 'inside'  (before = lower in paint order... see Layers.svelte)
export function moveNode(id, targetId, pos) {
  if (id === targetId) return;
  const src = findNode(app.doc, id);
  if (!src) return;
  // prevent dropping into own descendant
  if (src.node.type === 'group') {
    let bad = false;
    walk(src.node.children, (n) => { if (n.id === targetId) bad = true; });
    if (bad) return;
  }
  const item = clone(src.node);
  const tl = findLayer(app.doc, targetId);
  src.arr.splice(src.arr.indexOf(src.node), 1);
  if (tl) { tl.children.push(item); commit(); return; }
  const t = findNode(app.doc, targetId);
  if (!t) return;
  if (pos === 'inside' && t.node.type === 'group') t.node.children.push(item);
  else t.arr.splice(t.arr.indexOf(t.node) + (pos === 'after' ? 1 : 0), 0, item);
  commit();
}
export function addArtboard(name, x, y, w, h) {
  const ab = mkArtboard(name || `Artboard ${app.doc.artboards.length + 1}`, x, y, w, h);
  app.doc.artboards.push(ab);
  commit();
  return ab;
}
export function newArtboardAfter(w = 1000, h = 700) {
  const r = app.doc.artboards.reduce((m, a) => Math.max(m, a.x + a.w), 0);
  const top = app.doc.artboards.reduce((m, a) => Math.min(m, a.y), Infinity);
  const ab = addArtboard(null, r + 120, top === Infinity ? 0 : top, w, h);
  app.exportAb = ab.id;
  zoomToRect(ab);
  return ab;
}
export function deleteArtboard(id) {
  if (app.doc.artboards.length < 2) { toast('A document needs at least one artboard.', 'info'); return; }
  app.doc.artboards = app.doc.artboards.filter((a) => a.id !== id);
  commit();
}
export function duplicateArtboard(id) {
  const ab = app.doc.artboards.find((a) => a.id === id);
  if (!ab) return;
  const r = app.doc.artboards.reduce((m, a) => Math.max(m, a.x + a.w), 0);
  const dx = r + 120 - ab.x;
  const copy = { ...clone(ab), id: uid('a'), name: ab.name + ' copy', x: ab.x + dx };
  const layerKids = [];
  for (const l of app.doc.layers) {
    const inside = l.children.filter((n) => {
      const b = getBounds(n);
      return b.x + b.w / 2 >= ab.x && b.x + b.w / 2 <= ab.x + ab.w && b.y + b.h / 2 >= ab.y && b.y + b.h / 2 <= ab.y + ab.h;
    });
    layerKids.push([l, inside]);
  }
  for (const [l, inside] of layerKids) for (const n of inside) l.children.push(applyMatrix(cloneNode(n), mTranslate(dx, 0)));
  app.doc.artboards.push(copy);
  commit();
  zoomToRect(copy);
}
export function moveArtboardWithContent(ab, dx, dy, content) {
  ab.x += dx; ab.y += dy;
  for (const n of content) {
    const f = findNode(app.doc, n.id);
    if (f) f.arr[f.index] = applyMatrix(clone(f.node), mTranslate(dx, dy));
  }
}

/* ---------------- view ---------------- */
export function zoomAt(z, sx, sy) {
  z = Math.min(64, Math.max(0.02, z));
  const wx = (sx - app.view.x) / app.view.z, wy = (sy - app.view.y) / app.view.z;
  app.view.z = z;
  app.view.x = sx - wx * z;
  app.view.y = sy - wy * z;
}
export function zoomBy(f) { zoomAt(app.view.z * f, app.vp.w / 2, app.vp.h / 2); }
export function zoomToRect(r, pad = 60) {
  if (!r || !r.w || !r.h) return;
  const z = Math.min((app.vp.w - pad * 2) / r.w, (app.vp.h - pad * 2) / r.h);
  const zz = Math.min(8, Math.max(0.02, z));
  app.view.z = zz;
  app.view.x = app.vp.w / 2 - (r.x + r.w / 2) * zz;
  app.view.y = app.vp.h / 2 - (r.y + r.h / 2) * zz;
}
export function fitAll() {
  let r = null;
  for (const a of app.doc.artboards) r = unionRect(r, a);
  zoomToRect(r, 70);
}
export function fitSelection() {
  const b = selBounds();
  if (b) zoomToRect(b, 120); else fitAll();
}
export function zoomActual() { zoomAt(1, app.vp.w / 2, app.vp.h / 2); }

/* ---------------- misc ---------------- */
export function setTool(t) {
  if (app.tool === 'pen' && t !== 'pen') app.penEnd = (app.penEnd || 0) + 1; // signals canvas to finish pen path
  app.tool = t;
  if (t !== 'direct') { /* keep edit selection only in direct mode */ }
  if (t === 'direct' && app.sel.length === 1) app.editId = app.sel[0];
  if (t !== 'direct' && t !== 'pen') { app.editId = null; app.ptSel = []; }
}
export { cloneSubs, subsBounds };

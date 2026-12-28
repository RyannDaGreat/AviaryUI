// Application state: the document, history (undo/redo), engine wiring, persistence.

import { Engine } from './engine/engine.js';
import { numText } from './engine/format.js';
import { saveBlob, openTextFile, copyText, canvasToBlob, b64encode, b64decode, fsAccessSupported, insecureReason } from './io.js';
import { renderPNGCanvas, renderSVGString } from './export.js';
import { DEMOS } from './demos.js';

export const PALETTE = ['#2d70b3', '#c74440', '#388c46', '#6042a6', '#fa7e19', '#0fb5ae', '#d6409f', '#3a4150'];
export const DEFAULT_SETTINGS = { showGrid: true, showMinor: true, showAxes: true, showNumbers: true, piX: false, lockRatio: true };
export const DEFAULT_VIEW = { cx: 0, cy: 0, sx: 48, sy: 48 };
const AUTOSAVE_KEY = 'penguin-graph:autosave:v1';
const PREFS_KEY = 'penguin-graph:prefs:v1';

let idCounter = 0;
export function newId() {
  idCounter++;
  return 'i' + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 6) + idCounter.toString(36);
}

export const doc = $state({
  name: 'Untitled graph',
  items: [],
  settings: { ...DEFAULT_SETTINGS },
  view: { ...DEFAULT_VIEW },
});

export const ui = $state({
  selectedId: null,
  focusId: null,
  openMenu: null,
  exportKind: 'png',
  dialog: null, // 'help' | 'start' | 'export' | 'view' | 'share' | 'settings' | 'about'
  sidebar: true,
  keypad: false,
  toasts: [],
  canUndo: false,
  canRedo: false,
  playing: {},
  dirty: false,
  fileName: '',
  poi: null,
  shareUrl: '',
  loaded: false,
});

export const prefs = $state({ theme: 'auto', seenStart: false });

class Live {
  info = $state.raw({});
  rev = $state(0);
  plotErrors = $state.raw({});
}
export const live = new Live();
export const engine = new Engine();

/** Non-reactive handles shared between components. */
export const handles = { canvasSize: { w: 900, h: 600 }, canvasApi: null, fileHandle: null, activeInput: null, resolvedTheme: 'light' };

// ---------------- toasts ----------------
let toastId = 0;
export function toast(msg, kind = 'info', ms = 4200) {
  const id = ++toastId;
  ui.toasts.push({ id, msg, kind });
  if (ui.toasts.length > 5) ui.toasts.shift();
  if (ms > 0) setTimeout(() => dismissToast(id), ms);
  return id;
}
export function dismissToast(id) {
  const i = ui.toasts.findIndex((t) => t.id === id);
  if (i >= 0) ui.toasts.splice(i, 1);
}

// ---------------- items ----------------
let colorCounter = 0;
export function nextColor() { return PALETTE[colorCounter++ % PALETTE.length]; }

export function makeItem(type = 'expr', patch = {}) {
  const it = { id: newId(), type, text: '', color: nextColor(), hidden: false, style: {}, ...patch };
  if (type === 'table' && !it.cols) it.cols = [{ name: 'x_1', cells: ['', '', ''] }, { name: 'y_1', cells: ['', '', ''] }];
  if (type === 'note') { it.text = patch.text ?? ''; }
  return it;
}

const find = (id) => doc.items.find((i) => i.id === id);
const idx = (id) => doc.items.findIndex((i) => i.id === id);

// ---------------- engine wiring ----------------
function publish() {
  const m = {};
  for (const node of engine.nodes) m[node.id] = engine.info(node);
  live.info = m;
  live.rev++;
}

let autosaveTimer = 0;
let autosaveWarned = false;
function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    try {
      localStorage.setItem(AUTOSAVE_KEY, serializeDoc());
    } catch (e) {
      if (!autosaveWarned) { autosaveWarned = true; toast(`Autosave is unavailable (${e.message}). Use File → Save to keep your work.`, 'warn', 8000); }
    }
  }, 500);
}

export function flushAutosave() {
  if (!ui.loaded || !ui.dirty) return; // an untouched session leaves no trace, so the start screen shows again next time
  clearTimeout(autosaveTimer);
  try { localStorage.setItem(AUTOSAVE_KEY, serializeDoc()); } catch (e) { /* reported by scheduleAutosave */ }
}

export function refresh() {
  engine.update(doc.items);
  publish();
  ui.dirty = true;
  scheduleAutosave();
}

export function reportPlotErrors(map) {
  const cur = live.plotErrors;
  const a = JSON.stringify([...map.entries()].sort()), b = JSON.stringify(Object.entries(cur).sort());
  if (a === b) return;
  live.plotErrors = Object.fromEntries(map);
}

// ---------------- history ----------------
const undoStack = [];
const redoStack = [];
let lastKey = null, lastTime = 0;

function snap(withView) {
  return JSON.stringify({
    name: doc.name,
    items: $state.snapshot(doc.items),
    settings: $state.snapshot(doc.settings),
    view: withView ? { ...$state.snapshot(doc.view) } : undefined,
  });
}
function syncHist() { ui.canUndo = undoStack.length > 0; ui.canRedo = redoStack.length > 0; }

let batchDepth = 0;
export function batch(fn) {
  checkpoint();
  batchDepth++;
  try { fn(); } finally { batchDepth--; }
}

export function checkpoint(key = null, withView = false) {
  if (batchDepth > 0) return;
  const now = performance.now();
  if (key && key === lastKey && now - lastTime < 1000) { lastTime = now; return; }
  undoStack.push(snap(withView));
  if (undoStack.length > 300) undoStack.shift();
  redoStack.length = 0;
  lastKey = key; lastTime = now;
  syncHist();
}

function restore(json) {
  const d = JSON.parse(json);
  doc.name = d.name;
  doc.items = d.items;
  doc.settings = { ...DEFAULT_SETTINGS, ...d.settings };
  if (d.view) Object.assign(doc.view, d.view);
  if (ui.selectedId && !doc.items.some((i) => i.id === ui.selectedId)) ui.selectedId = null;
  ui.playing = {};
  ui.poi = null;
  refresh();
}

export function undo() {
  if (!undoStack.length) { toast('Nothing to undo', 'info', 1500); return; }
  const top = undoStack.pop();
  redoStack.push(snap(!!JSON.parse(top).view));
  lastKey = null;
  restore(top);
  syncHist();
}
export function redo() {
  if (!redoStack.length) { toast('Nothing to redo', 'info', 1500); return; }
  const top = redoStack.pop();
  undoStack.push(snap(!!JSON.parse(top).view));
  lastKey = null;
  restore(top);
  syncHist();
}

// ---------------- document edits ----------------
export function setText(id, text) {
  const it = find(id);
  if (!it || it.text === text) return;
  checkpoint('text:' + id);
  it.text = text;
  refresh();
}

export function addItem(type = 'expr', { afterId = null, patch = {}, focus = true } = {}) {
  checkpoint();
  const it = makeItem(type, patch);
  const i = afterId ? idx(afterId) : -1;
  if (i >= 0) doc.items.splice(i + 1, 0, it); else doc.items.push(it);
  if (focus) ui.focusId = it.id;
  refresh();
  return it;
}

export function removeItem(id) {
  const i = idx(id);
  if (i < 0) return;
  checkpoint();
  const prev = doc.items[i - 1] || doc.items[i + 1];
  doc.items.splice(i, 1);
  delete ui.playing[id];
  if (ui.selectedId === id) { ui.selectedId = null; ui.poi = null; }
  if (!doc.items.length) {
    const it = makeItem('expr');
    doc.items.push(it);
    ui.focusId = it.id;
  } else if (prev) ui.focusId = prev.id;
  refresh();
}

export function duplicateItem(id) {
  const i = idx(id);
  if (i < 0) return;
  checkpoint();
  const copy = JSON.parse(JSON.stringify($state.snapshot(doc.items[i])));
  copy.id = newId();
  const node = engine.byId.get(id);
  if (node && (node.kind === 'slider' || node.kind === 'fn' || node.kind === 'def')) copy.text = ''; // avoid duplicate definitions
  doc.items.splice(i + 1, 0, copy);
  ui.focusId = copy.id;
  refresh();
}

export function moveItem(id, dir) {
  const i = idx(id), j = i + dir;
  if (i < 0 || j < 0 || j >= doc.items.length) return;
  checkpoint();
  const [it] = doc.items.splice(i, 1);
  doc.items.splice(j, 0, it);
  refresh();
}

export function setColor(id, color) {
  const it = find(id); if (!it) return;
  checkpoint('color:' + id);
  it.color = color;
  live.rev++;
  ui.dirty = true; scheduleAutosave();
}
export function setStyle(id, patch) {
  const it = find(id); if (!it) return;
  checkpoint('style:' + id + Object.keys(patch).join());
  it.style = { ...(it.style || {}), ...patch };
  live.rev++;
  ui.dirty = true; scheduleAutosave();
}
export function toggleHidden(id) {
  const it = find(id); if (!it) return;
  checkpoint();
  it.hidden = !it.hidden;
  live.rev++;
  ui.dirty = true; scheduleAutosave();
}
export function setSliderSetting(id, patch) {
  const it = find(id); if (!it) return;
  checkpoint('slidercfg:' + id + Object.keys(patch).join());
  it.slider = { ...(it.slider || {}), ...patch };
  refresh();
}
export function setDomain(id, patch) {
  const it = find(id); if (!it) return;
  checkpoint('domain:' + id + Object.keys(patch).join());
  it.domain = { ...(it.domain || {}), ...patch };
  refresh();
}
export function setSettings(patch) {
  checkpoint('settings:' + Object.keys(patch).join());
  Object.assign(doc.settings, patch);
  live.rev++;
  ui.dirty = true; scheduleAutosave();
}
export function setName(name) {
  checkpoint('name');
  doc.name = name;
  ui.dirty = true; scheduleAutosave();
}

// ---------------- sliders ----------------
export function setSliderValue(id, v, record = true) {
  const it = find(id);
  const node = engine.byId.get(id);
  if (!it || !node || node.kind !== 'slider') return;
  if (record) checkpoint('slider:' + id);
  engine.setSlider(id, v);
  it.text = `${node.slider.name}=${numText(v)}`;
  publish();
  ui.dirty = true; scheduleAutosave();
}

let raf = 0, lastT = 0;
const dirs = {};
function animate(t) {
  const dt = Math.min(0.08, (t - lastT) / 1000 || 0.016);
  lastT = t;
  let any = false;
  for (const id of Object.keys(ui.playing)) {
    if (!ui.playing[id]) continue;
    const node = engine.byId.get(id);
    const it = find(id);
    if (!node || node.kind !== 'slider' || !it) { delete ui.playing[id]; continue; }
    any = true;
    const { min, max } = node.slider;
    const speed = it.slider?.speed ?? 1;
    const mode = it.slider?.mode ?? 'bounce';
    const range = max - min;
    let dir = dirs[id] ?? 1;
    let v = node.sliderValue + dir * (range / 8) * speed * dt;
    if (v > max) {
      if (mode === 'loop') v = min + (v - max);
      else if (mode === 'once') { v = max; ui.playing[id] = false; }
      else { v = max - (v - max); dir = -1; }
    } else if (v < min) {
      if (mode === 'loop') v = max - (min - v);
      else { v = min + (min - v); dir = 1; }
    }
    v = Math.min(max, Math.max(min, v));
    dirs[id] = dir;
    engine.setSlider(id, v);
    it.text = `${node.slider.name}=${numText(v)}`;
  }
  if (any) {
    publish();
    ui.dirty = true; scheduleAutosave();
    raf = requestAnimationFrame(animate);
  } else raf = 0;
}
function startLoop() {
  if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(animate); }
}
export function togglePlay(id) {
  const node = engine.byId.get(id);
  if (!node || node.kind !== 'slider') return;
  const on = !ui.playing[id];
  if (on) {
    const { min, max } = node.slider;
    if (node.sliderValue >= max - 1e-9 && (find(id)?.slider?.mode === 'once')) setSliderValue(id, min, false);
  }
  ui.playing[id] = on;
  const it = find(id);
  if (it) it.slider = { ...(it.slider || {}), anim: on };
  if (on) startLoop();
}
export function playAll() {
  const all = engine.nodes.filter((n) => n.kind === 'slider');
  if (!all.length) { toast('No sliders yet. Define one like a=1', 'info', 2500); return; }
  // sliders flagged for animation (the demos' main ones, or ones you played before); otherwise all of them
  const flagged = all.filter((n) => find(n.id)?.slider?.anim);
  const sliders = flagged.length ? flagged : all;
  const anyOn = Object.values(ui.playing).some(Boolean);
  if (anyOn) { for (const id of Object.keys(ui.playing)) ui.playing[id] = false; return; }
  for (const n of sliders) ui.playing[n.id] = true;
  startLoop();
}
export function anyPlaying() { return Object.values(ui.playing).some(Boolean); }

export function addSliderFor(name, afterId) {
  addItem('expr', { afterId, patch: { text: `${name}=1` }, focus: false });
}

// ---------------- tables ----------------
function ensureTrailingRow(it) {
  const n = Math.max(...it.cols.map((c) => c.cells.length), 1);
  for (const c of it.cols) while (c.cells.length < n) c.cells.push('');
  const lastFilled = it.cols.some((c) => String(c.cells[n - 1] ?? '').trim() !== '');
  if (lastFilled) for (const c of it.cols) c.cells.push('');
}
export function setCell(id, ci, ri, text) {
  const it = find(id); if (!it || !it.cols[ci]) return;
  checkpoint(`cell:${id}:${ci}:${ri}`);
  it.cols[ci].cells[ri] = text;
  ensureTrailingRow(it);
  refresh();
}
export function setColName(id, ci, name) {
  const it = find(id); if (!it || !it.cols[ci]) return;
  checkpoint(`colname:${id}:${ci}`);
  it.cols[ci].name = name;
  refresh();
}
export function addColumn(id) {
  const it = find(id); if (!it) return;
  checkpoint();
  const n = it.cols[0].cells.length;
  const last = it.cols[it.cols.length - 1].name;
  const m = /^([a-z]+)_?(\d*)$/i.exec(last);
  let name = 'y_' + (it.cols.length);
  if (m) { const k = Number(m[2] || 0) + 1; name = `${m[1]}_${k}`; }
  it.cols.push({ name, cells: new Array(n).fill('') });
  refresh();
}
export function removeColumn(id, ci) {
  const it = find(id); if (!it || it.cols.length <= 1) return;
  checkpoint();
  it.cols.splice(ci, 1);
  refresh();
}
export function removeRow(id, ri) {
  const it = find(id); if (!it) return;
  checkpoint();
  for (const c of it.cols) c.cells.splice(ri, 1);
  ensureTrailingRow(it);
  if (it.cols[0].cells.length === 0) for (const c of it.cols) c.cells.push('');
  refresh();
}
export function dragTablePoint(id, xcol, ycol, row, wx, wy, decimals) {
  const it = find(id); if (!it) return;
  checkpoint('drag:' + id);
  it.cols[xcol].cells[row] = numText(wx, decimals);
  it.cols[ycol].cells[row] = numText(wy, decimals);
  refresh();
}

export function freeName(bases) {
  const taken = (n) => {
    const c = engine.reg.cells.get(n), f = engine.reg.fns.get(n);
    return (c && c.defined) || (f && f.defined);
  };
  for (const b of bases) if (!taken(b)) return b;
  const b = bases[0];
  for (let k = 1; k < 100; k++) if (!taken(`${b}_${k}`)) return `${b}_${k}`;
  return b + '_x';
}

export function addRegression(tableId, kind) {
  const it = find(tableId); if (!it) return;
  const x = it.cols[0].name, y = (it.cols[1] || it.cols[0]).name;
  const sfx = (nm) => freeName([nm]);
  let text;
  if (kind === 'linear') { const m = sfx('m'), b = sfx('b'); text = `${y}~${m} ${x}+${b}`; }
  else if (kind === 'quadratic') { const a = sfx('a'), b = sfx('b'), c = sfx('c'); text = `${y}~${a} ${x}^2+${b} ${x}+${c}`; }
  else if (kind === 'exponential') { const a = sfx('a'), b = sfx('b'); text = `${y}~${a} e^(${b} ${x})`; }
  else if (kind === 'power') { const a = sfx('a'), b = sfx('b'); text = `${y}~${a} ${x}^${b}`; }
  else text = `${y}~a ${x}+b`;
  addItem('expr', { afterId: tableId, patch: { text }, focus: false });
}

// ---------------- calculus helpers ----------------
function functionOf(id) {
  const it = find(id), node = engine.byId.get(id);
  if (!it || !node) return null;
  if (node.kind === 'fn') {
    const m = /^\s*([A-Za-z]+(?:_[A-Za-z0-9]+)?)\s*\(/.exec(it.text);
    if (m) return { name: m[1], created: false };
  }
  const m = /^\s*y\s*=\s*(.+)$/.exec(it.text);
  if (m && node.kind === 'curve') return { name: null, body: m[1].replace(/\{.*\}\s*$/, '').trim(), created: true };
  if (node.kind === 'curve' && !/[=<>~]/.test(it.text)) return { name: null, body: it.text.replace(/\{.*\}\s*$/, '').trim(), created: true };
  return null;
}
function ensureFn(id) {
  const f = functionOf(id);
  if (!f) { toast('Select a function first (like y=x^2 or f(x)=sin(x))', 'warn'); return null; }
  if (f.name) return { name: f.name, after: id };
  const name = freeName(['f', 'g', 'h', 'p', 'q']);
  const made = addItem('expr', { afterId: id, patch: { text: `${name}(x)=${f.body}`, color: find(id).color, hidden: true }, focus: false });
  return { name, after: made.id };
}
export function addDerivative(id) {
  batch(() => {
    const fn = ensureFn(id); if (!fn) return;
    addItem('expr', { afterId: fn.after, patch: { text: `y=${fn.name}'(x)`, style: { dash: 'dashed' }, color: nextColor() }, focus: false });
  });
}
export function addTangent(id) {
  batch(() => {
    const e = ensureFn(id); if (!e) return;
    const fn = e.name;
    const a = freeName(['a', 'c', 'x_0']);
    const s = addItem('expr', { afterId: e.after, patch: { text: `${a}=1` }, focus: false });
    const line = addItem('expr', { afterId: s.id, patch: { text: `y=${fn}(${a})+${fn}'(${a})(x-${a})`, color: nextColor() }, focus: false });
    addItem('expr', { afterId: line.id, patch: { text: `(${a},${fn}(${a}))`, color: line.color }, focus: false });
    toast(`Tangent line added. Drag the ${a} slider (or press Space to animate).`, 'ok');
  });
}
export function addIntegralArea(id) {
  batch(() => {
    const e = ensureFn(id); if (!e) return;
    const fn = e.name;
    const a = freeName(['a', 'c']);
    const b = freeName(['b', 'd']);
    const s1 = addItem('expr', { afterId: e.after, patch: { text: `${a}=-1` }, focus: false });
    const s2 = addItem('expr', { afterId: s1.id, patch: { text: `${b}=2` }, focus: false });
    const area = addItem('expr', { afterId: s2.id, patch: { text: `min(0,${fn}(x))<=y<=max(0,${fn}(x)) {${a}<=x<=${b}}`, color: nextColor(), style: { fill: 0.35 } }, focus: false });
    addItem('expr', { afterId: area.id, patch: { text: `int(${a},${b},${fn}(x))`, color: area.color }, focus: false });
    toast('Shaded area added with sliders for its bounds.', 'ok');
  });
}

// ---------------- dragging points ----------------
export function applyDragEdits(edits) {
  if (!edits) return;
  checkpoint('drag:' + edits.itemId);
  let structural = false;
  if (edits.text !== null && edits.text !== undefined) {
    const it = find(edits.itemId);
    if (it) { it.text = edits.text; structural = true; }
  }
  for (const s of edits.sliders) {
    const node = engine.byId.get(s.id);
    const it = find(s.id);
    if (node && it) { engine.setSlider(s.id, s.value); it.text = `${s.name}=${numText(s.value)}`; }
  }
  if (structural) refresh(); else { publish(); ui.dirty = true; scheduleAutosave(); }
}

// ---------------- documents ----------------
export function serializeDoc() {
  return JSON.stringify({
    format: 'penguin-graph', version: 1, name: doc.name,
    items: $state.snapshot(doc.items), settings: $state.snapshot(doc.settings), view: $state.snapshot(doc.view),
  }, null, 1);
}

const HEX = /^#[0-9a-fA-F]{6}$/;
function str(v, d = '') { return typeof v === 'string' ? v : d; }
function num(v) { return typeof v === 'number' && Number.isFinite(v) ? v : undefined; }

export function sanitizeDoc(obj) {
  if (!obj || typeof obj !== 'object' || obj.format !== 'penguin-graph') throw new Error('This is not a Penguin Graph file');
  if (!Array.isArray(obj.items)) throw new Error('The file has no items');
  if (obj.version > 1) throw new Error('This file was made by a newer version of Penguin Graph');
  const items = obj.items.slice(0, 500).map((raw0) => {
    const raw = raw0 && typeof raw0 === 'object' ? raw0 : {};
    const type = ['expr', 'table', 'note'].includes(raw.type) ? raw.type : 'expr';
    const it = { id: typeof raw.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(raw.id) ? raw.id : newId(), type, text: str(raw.text), color: HEX.test(raw.color) ? raw.color : nextColor(), hidden: !!raw.hidden, style: {} };
    if (raw.style && typeof raw.style === 'object') {
      const s = raw.style;
      for (const k of ['width', 'size', 'fill']) if (num(s[k]) !== undefined) it.style[k] = s[k];
      if (['solid', 'dashed', 'dotted'].includes(s.dash)) it.style.dash = s.dash;
      for (const k of ['lines', 'points']) if (typeof s[k] === 'boolean') it.style[k] = s[k];
      if (['none', 'coords', 'text'].includes(s.label)) it.style.label = s.label;
      if (typeof s.labelText === 'string') it.style.labelText = s.labelText.slice(0, 80);
    }
    if (raw.slider && typeof raw.slider === 'object') {
      it.slider = {};
      for (const k of ['min', 'max', 'step']) if (typeof raw.slider[k] === 'string') it.slider[k] = raw.slider[k];
      if (num(raw.slider.speed) !== undefined) it.slider.speed = raw.slider.speed;
      if (['loop', 'bounce', 'once'].includes(raw.slider.mode)) it.slider.mode = raw.slider.mode;
      if (typeof raw.slider.anim === 'boolean') it.slider.anim = raw.slider.anim;
    }
    if (raw.domain && typeof raw.domain === 'object') {
      it.domain = {};
      for (const k of ['min', 'max']) if (typeof raw.domain[k] === 'string') it.domain[k] = raw.domain[k];
    }
    if (type === 'table') {
      const cols = Array.isArray(raw.cols) ? raw.cols.slice(0, 12) : [];
      it.cols = cols.map((c0, i) => {
        const c = c0 && typeof c0 === 'object' ? c0 : {};
        return {
          name: str(c.name, `c_${i + 1}`),
          cells: (Array.isArray(c.cells) ? c.cells : []).slice(0, 2000).map((x) => String(x ?? '')),
          ...(HEX.test(c.color) ? { color: c.color } : {}),
        };
      });
      if (!it.cols.length) it.cols = [{ name: 'x_1', cells: ['', '', ''] }, { name: 'y_1', cells: ['', '', ''] }];
      const n = Math.max(...it.cols.map((c) => c.cells.length));
      for (const c of it.cols) while (c.cells.length < n) c.cells.push('');
    }
    return it;
  });
  const seen = new Set();
  for (const it of items) { while (seen.has(it.id)) it.id = newId(); seen.add(it.id); }
  const v = obj.view || {};
  const view = (num(v.cx) !== undefined && num(v.cy) !== undefined && v.sx > 0 && v.sy > 0)
    ? { cx: v.cx, cy: v.cy, sx: v.sx, sy: v.sy } : undefined;
  const settings = {};
  if (obj.settings && typeof obj.settings === 'object') {
    for (const k of Object.keys(DEFAULT_SETTINGS)) if (typeof obj.settings[k] === 'boolean') settings[k] = obj.settings[k];
  }
  return { name: str(obj.name, 'Untitled graph').slice(0, 120) || 'Untitled graph', items: items.length ? items : [makeItem('expr')], view, settings };
}

export function loadDocument(obj, { undoable = true } = {}) {
  const d = sanitizeDoc(obj);
  if (undoable) checkpoint(null, true);
  doc.name = d.name;
  doc.items = d.items;
  doc.settings = { ...DEFAULT_SETTINGS, ...d.settings };
  doc.view = d.view ? { ...d.view } : { ...DEFAULT_VIEW };
  ui.selectedId = null; ui.poi = null; ui.playing = {};
  refresh();
  ui.dirty = false;
  handles.canvasApi?.settle?.();
}

export function newDocument() {
  checkpoint(null, true);
  doc.name = 'Untitled graph';
  doc.items = [makeItem('expr')];
  doc.settings = { ...DEFAULT_SETTINGS };
  doc.view = { ...DEFAULT_VIEW };
  ui.selectedId = null; ui.poi = null; ui.playing = {}; ui.fileName = '';
  handles.fileHandle = null;
  ui.focusId = doc.items[0].id;
  refresh();
  ui.dirty = false;
}

export function loadDemo(id) {
  const d = DEMOS.find((x) => x.id === id);
  if (!d) return;
  const made = d.make();
  loadDocument({ format: 'penguin-graph', version: 1, ...made, name: d.title });
  handles.fileHandle = null;
  ui.fileName = '';
  ui.dialog = null;
  ui.toasts.length = 0;
  toast(`Opened demo “${d.title}”. Undo (Ctrl+Z) brings your previous graph back.`, 'ok', 4500);
}

function filenameFor(name) {
  const slug = (name || 'graph').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'graph';
  return `${slug}.penguin.json`;
}

export async function saveDoc({ as = false } = {}) {
  const blob = new Blob([serializeDoc()], { type: 'application/json' });
  const res = await saveBlob(blob, filenameFor(doc.name), {
    types: [{ description: 'Penguin Graph', accept: { 'application/json': ['.json'] } }],
    handle: handles.fileHandle, forcePicker: as,
  });
  if (res.ok) {
    if (res.handle) handles.fileHandle = res.handle;
    ui.fileName = res.name; ui.dirty = false;
    toast(res.method === 'download' ? `Downloaded ${res.name}` : `Saved ${res.name}`, 'ok');
    if (res.note) toast(res.note, 'warn', 7000);
  } else if (!res.cancelled) toast(`Could not save: ${res.error}`, 'error', 8000);
}

export async function openDoc() {
  const r = await openTextFile();
  if (r.cancelled) return;
  if (!r.ok) { toast(`Could not open the file: ${r.error}`, 'error', 8000); return; }
  openFromText(r.text, r.name, r.handle);
}

export function openFromText(text, name, handle = null) {
  try {
    const obj = JSON.parse(text);
    loadDocument(obj);
    handles.fileHandle = handle || null;
    ui.fileName = name || '';
    ui.dialog = null;
    toast(`Opened ${name || 'file'}`, 'ok');
  } catch (e) {
    toast(`Could not open ${name || 'the file'}: ${e instanceof SyntaxError ? 'it is not valid JSON' : e.message}`, 'error', 8000);
  }
}

export function shareLink() {
  const url = `${location.origin}${location.pathname}#g=${b64encode(serializeDoc())}`;
  ui.shareUrl = url;
  ui.dialog = 'share';
  copyText(url).then((ok) => {
    if (ok) toast('Link copied to the clipboard', 'ok');
  });
}

// ---------------- export ----------------
export async function exportPNG({ scale = 2, transparent = false } = {}) {
  try {
    const { w, h } = handles.canvasSize;
    const canvas = renderPNGCanvas(engine, doc.items, doc.view, { w, h }, doc.settings, handles.resolvedTheme, { scale, transparent });
    const blob = await canvasToBlob(canvas);
    const res = await saveBlob(blob, filenameFor(doc.name).replace('.penguin.json', '.png'), {
      types: [{ description: 'PNG image', accept: { 'image/png': ['.png'] } }], forcePicker: true,
    });
    if (res.ok) toast(res.method === 'download' ? `Downloaded ${res.name}` : `Saved ${res.name}`, 'ok');
    else if (!res.cancelled) toast(`Could not export PNG: ${res.error}`, 'error', 8000);
  } catch (e) { toast(`Could not export PNG: ${e.message}`, 'error', 8000); }
}
export async function exportSVG({ background = true } = {}) {
  try {
    const { w, h } = handles.canvasSize;
    const svg = renderSVGString(engine, doc.items, doc.view, { w, h }, doc.settings, handles.resolvedTheme, { background });
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const res = await saveBlob(blob, filenameFor(doc.name).replace('.penguin.json', '.svg'), {
      types: [{ description: 'SVG image', accept: { 'image/svg+xml': ['.svg'] } }], forcePicker: true,
    });
    if (res.ok) toast(res.method === 'download' ? `Downloaded ${res.name}` : `Saved ${res.name}`, 'ok');
    else if (!res.cancelled) toast(`Could not export SVG: ${res.error}`, 'error', 8000);
  } catch (e) { toast(`Could not export SVG: ${e.message}`, 'error', 8000); }
}

// ---------------- prefs / init ----------------
export function savePrefs() {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify($state.snapshot(prefs))); } catch (e) { /* non-fatal */ }
}
export function setTheme(t) { prefs.theme = t; savePrefs(); }

export function platformNotice() { return insecureReason(); }
export { fsAccessSupported };

export function init() {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
    if (p && typeof p === 'object') { if (['auto', 'light', 'dark'].includes(p.theme)) prefs.theme = p.theme; prefs.seenStart = !!p.seenStart; }
  } catch (e) { /* ignore */ }
  let loaded = false;
  // 1. link
  const h = location.hash;
  if (h.startsWith('#g=')) {
    try {
      loadDocument(JSON.parse(b64decode(h.slice(3))), { undoable: false });
      toast('Loaded the graph from the link', 'ok');
      loaded = true;
    } catch (e) { toast(`The link could not be read: ${e.message}`, 'error', 8000); }
  }
  // 2. autosave
  if (!loaded) {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (raw) {
        loadDocument(JSON.parse(raw), { undoable: false });
        loaded = true;
        ui.fileName = '';
      }
    } catch (e) { toast(`Could not restore your last session (${e.message}).`, 'warn', 6000); }
  }
  if (!loaded) {
    doc.items = [makeItem('expr', { text: 'y=x^2' })];
    refresh();
    clearTimeout(autosaveTimer);
    ui.dialog = 'start';
  }
  ui.dirty = false;
  ui.loaded = true;
}

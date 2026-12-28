// Application state (Svelte 5 runes), undo/redo history, persistence and actions.
import { DEMOS, TEMPLATES } from './demos.js';
import { caps, saveBlob, openTextFile, isAbort, copyText, capabilityNote } from './fileio.js';
import { buildStl } from './stl.js';
import { fmtNum } from './expr.js';

export const PALETTE = ['#4cc9f0', '#ff7b6b', '#5eead4', '#fbbf24', '#a78bfa', '#f472b6', '#a3e635', '#fb923c'];
export const DEFAULT_CAM = { pos: [14, -17, 11.5], target: [0, 0, 0] };
const AUTOSAVE_KEY = 'penguin-graph-3d.autosave.v1';
const APP_ID = 'penguin-graph-3d';

let counter = 0;
export function uid() {
  counter++;
  return 'r' + counter.toString(36) + Math.random().toString(36).slice(2, 5);
}

export function rowDefaults(i = 0) {
  return {
    color: PALETTE[i % PALETTE.length], visible: true, opacity: 1, style: 'surface', cmode: 'solid', cmap: 'viridis',
    cexpr: '', cmin: '', cmax: '', contours: 0, contourProj: false, projZ: false, projX: false, projY: false,
    res: 1, width: 3, size: 5, label: false, density: 7, vscale: 1, vnorm: false, open: false,
  };
}

export function mkRow(text = '', over = {}, index = 0) {
  return { id: uid(), text, ...rowDefaults(index), ...over };
}

export function blankDoc() {
  return {
    name: 'Untitled graph',
    rows: [],
    bounds: { x: [-5, 5], y: [-5, 5], z: [-5, 5] },
    equal: false,
    theme: 'dark',
    view: { grid: true, axes: true, box: true, labels: true, walls: true, autoRotate: false },
    clip: { on: false, min: [-5, -5, -5], max: [5, 5, 5] },
    camera: null,
  };
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const clampStr = (s, n) => String(s ?? '').slice(0, n);

function sanitizeRange(r, def) {
  if (Array.isArray(r) && r.length === 2 && isNum(r[0]) && isNum(r[1]) && r[1] > r[0]) return [r[0], r[1]];
  return def.slice();
}

/** Validate and normalise an arbitrary parsed JSON value into a document. Throws Error with a readable reason. */
export function sanitizeDoc(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('The file is not a JSON object.');
  const d = raw.doc && typeof raw.doc === 'object' ? raw.doc : raw;
  if (!Array.isArray(d.rows)) throw new Error('The file has no list of expressions (“rows”). Is it a Penguin Graph 3D file?');
  const doc = blankDoc();
  doc.name = clampStr(d.name || 'Untitled graph', 80);
  const seen = new Set();
  d.rows.slice(0, 300).forEach((r, i) => {
    if (!r || typeof r !== 'object' || typeof r.text !== 'string') return;
    const def = rowDefaults(i);
    const row = { id: typeof r.id === 'string' && !seen.has(r.id) && /^[\w-]{1,24}$/.test(r.id) ? r.id : uid(), text: clampStr(r.text, 2000) };
    seen.add(row.id);
    for (const k of Object.keys(def)) {
      const v = r[k];
      if (v === undefined) { row[k] = def[k]; continue; }
      if (typeof def[k] === 'boolean') row[k] = !!v;
      else if (typeof def[k] === 'number') row[k] = isNum(v) ? v : def[k];
      else row[k] = clampStr(v, 400);
    }
    if (!['surface', 'mesh', 'wire'].includes(row.style)) row.style = 'surface';
    if (!['solid', 'height', 'custom'].includes(row.cmode)) row.cmode = 'solid';
    row.res = Math.max(0, Math.min(3, Math.round(row.res)));
    row.opacity = Math.max(0.05, Math.min(1, row.opacity));
    row.contours = Math.max(0, Math.min(60, Math.round(row.contours)));
    if (!/^#[0-9a-fA-F]{6}$/.test(row.color)) row.color = def.color;
    if (r.slider && typeof r.slider === 'object') {
      const s = r.slider;
      row.slider = {
        min: isNum(s.min) ? s.min : -5, max: isNum(s.max) ? s.max : 5, step: isNum(s.step) ? s.step : 0,
        speed: isNum(s.speed) ? s.speed : 0.12, mode: ['loop', 'bounce', 'once'].includes(s.mode) ? s.mode : 'loop', playing: !!s.playing,
      };
    }
    doc.rows.push(row);
  });
  const b = d.bounds || {};
  doc.bounds = { x: sanitizeRange(b.x, [-5, 5]), y: sanitizeRange(b.y, [-5, 5]), z: sanitizeRange(b.z, [-5, 5]) };
  doc.equal = !!d.equal;
  doc.theme = d.theme === 'light' ? 'light' : 'dark';
  if (d.view && typeof d.view === 'object') for (const k of Object.keys(doc.view)) if (typeof d.view[k] === 'boolean') doc.view[k] = d.view[k];
  if (d.clip && typeof d.clip === 'object') {
    const arr3 = (a, def) => (Array.isArray(a) && a.length === 3 && a.every(isNum) ? a.slice() : def.slice());
    doc.clip = { on: !!d.clip.on, min: arr3(d.clip.min, doc.bounds && [doc.bounds.x[0], doc.bounds.y[0], doc.bounds.z[0]]), max: arr3(d.clip.max, [doc.bounds.x[1], doc.bounds.y[1], doc.bounds.z[1]]) };
  } else doc.clip = { on: false, min: [doc.bounds.x[0], doc.bounds.y[0], doc.bounds.z[0]], max: [doc.bounds.x[1], doc.bounds.y[1], doc.bounds.z[1]] };
  const c = d.camera;
  if (c && Array.isArray(c.pos) && c.pos.length === 3 && c.pos.every(isNum) && Array.isArray(c.target) && c.target.length === 3 && c.target.every(isNum)) doc.camera = { pos: c.pos.slice(), target: c.target.slice() };
  if (!doc.rows.length) doc.rows.push(mkRow('', {}, 0));
  return doc;
}

export function demoToDoc(demo) {
  const base = blankDoc();
  const d = demo.doc;
  const doc = { ...base, ...JSON.parse(JSON.stringify({ bounds: d.bounds, equal: !!d.equal, clip: d.clip, camera: d.camera })) };
  doc.name = demo.name;
  doc.bounds = d.bounds ? JSON.parse(JSON.stringify(d.bounds)) : base.bounds;
  doc.clip = d.clip ? { on: !!d.clip.on, min: d.clip.min.slice(), max: d.clip.max.slice() } : { on: false, min: [doc.bounds.x[0], doc.bounds.y[0], doc.bounds.z[0]], max: [doc.bounds.x[1], doc.bounds.y[1], doc.bounds.z[1]] };
  doc.view = { ...base.view };
  doc.theme = 'dark';
  let gi = 0;
  doc.rows = d.rows.map((r) => {
    const { text, ...over } = r;
    const isGraph = !text.trim().startsWith('#');
    const row = mkRow(text, over, gi);
    if (isGraph && !over.color) gi++;
    return row;
  });
  return doc;
}

// ---------- reactive state ----------
export const app = $state({
  doc: blankDoc(),
  info: {},
  rstatus: {},
  ui: {
    dialog: '', menu: '', tab: 'exprs', trace: false, selected: null, sidebarOpen: true, focusId: null,
    tris: 0, canUndo: false, canRedo: false, hover: null, pins: [], toasts: [], dirty: false, fileName: '',
    cameraNonce: 0, webgl: true, webglError: '', storageWarn: '', playing: false, traceLocked: false,
    secure: caps.secure, fsa: caps.fsaSave && caps.fsaOpen, fileNote: capabilityNote(), sidebarW: 400, busy: '',
    pngOpts: { scale: 2, transparent: false }, stlOpts: { size: 80 }, showHud: true, shareText: '', stepRequest: null, pinRequest: 0,
  },
});

let engine = null;
let scene = null;
let fileHandle = null;
export function bindEngine(e, s) { engine = e; scene = s; }
export function getScene() { return scene; }
export function getEngine() { return engine; }

// ---------- toasts ----------
let toastId = 0;
export function toast(msg, level = 'info', ms = 4200) {
  const id = ++toastId;
  app.ui.toasts.push({ id, msg, level });
  if (app.ui.toasts.length > 5) app.ui.toasts.shift();
  if (ms > 0) setTimeout(() => dismissToast(id), ms);
  return id;
}
export function dismissToast(id) {
  const i = app.ui.toasts.findIndex((t) => t.id === id);
  if (i >= 0) app.ui.toasts.splice(i, 1);
}

// ---------- history ----------
const hist = { undo: [], redo: [], present: '', key: '', t: 0 };
function snap() {
  const d = $state.snapshot(app.doc);
  delete d.camera;
  return JSON.stringify(d);
}
function flags() {
  app.ui.canUndo = hist.undo.length > 0;
  app.ui.canRedo = hist.redo.length > 0;
}
export function resetHistory() {
  hist.undo = []; hist.redo = []; hist.present = snap(); hist.key = ''; flags();
}
function commit(key) {
  const s = snap();
  if (s === hist.present) return;
  const now = performance.now();
  if (key && key === hist.key && now - hist.t < 1000) {
    hist.present = s; hist.t = now;
  } else {
    hist.undo.push(hist.present);
    if (hist.undo.length > 300) hist.undo.shift();
    hist.present = s; hist.key = key || ''; hist.t = now;
  }
  hist.redo = [];
  flags();
}
function restore(s) {
  const d = JSON.parse(s);
  d.camera = app.doc.camera;
  app.doc = d;
  app.ui.dirty = true;
  engine && engine.setDoc(app.doc);
  scheduleAutosave();
}
export function undo() {
  if (!hist.undo.length) { toast('Nothing to undo', 'info', 1500); return; }
  hist.redo.push(hist.present);
  hist.present = hist.undo.pop();
  hist.key = '';
  restore(hist.present);
  flags();
}
export function redo() {
  if (!hist.redo.length) { toast('Nothing to redo', 'info', 1500); return; }
  hist.undo.push(hist.present);
  hist.present = hist.redo.pop();
  hist.key = '';
  restore(hist.present);
  flags();
}

// ---------- change plumbing ----------
let autosaveTimer = null;
function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(autosave, 700);
}
function autosave() {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ app: APP_ID, version: 1, doc: $state.snapshot(app.doc) }));
    app.ui.storageWarn = '';
  } catch (e) {
    if (!app.ui.storageWarn) {
      app.ui.storageWarn = 'Autosave is unavailable in this browser (' + (e && e.name ? e.name : 'storage blocked') + '). Use File → Save to keep your work.';
      toast(app.ui.storageWarn, 'warn', 7000);
    }
  }
}
export function loadAutosave() {
  try {
    const t = localStorage.getItem(AUTOSAVE_KEY);
    if (!t) return null;
    return sanitizeDoc(JSON.parse(t));
  } catch (e) {
    console.warn('autosave ignored', e);
    return null;
  }
}

function changed(key) {
  commit(key);
  app.ui.dirty = true;
  engine && engine.setDoc(app.doc);
  scheduleAutosave();
}
export const touch = changed;

export function findRow(id) { return app.doc.rows.find((r) => r.id === id); }

// ---------- document actions ----------
export function setDocument(doc, { name } = {}) {
  app.doc = doc;
  if (name) app.doc.name = name;
  app.ui.dirty = false;
  app.ui.pins = [];
  app.ui.hover = null;
  app.ui.traceLocked = false;
  app.ui.selected = doc.rows[0] ? doc.rows[0].id : null;
  app.ui.cameraNonce++;
  resetHistory();
  engine && engine.setDoc(app.doc);
  scheduleAutosave();
}

export function newDocument() {
  const d = blankDoc();
  d.rows.push(mkRow('z = sin(x)*cos(y)', { cmode: 'height', cmap: 'viridis' }, 0));
  fileHandle = null;
  app.ui.fileName = '';
  setDocument(d);
  app.ui.dialog = '';
  setTimeout(() => { app.ui.focusId = app.doc.rows[0].id; }, 50);
}

export function openDemo(id) {
  const demo = DEMOS.find((d) => d.id === id);
  if (!demo) { toast('Unknown demo ‘' + id + '’', 'error'); return; }
  fileHandle = null;
  app.ui.fileName = '';
  setDocument(demoToDoc(demo));
  app.ui.dialog = '';
  app.ui.menu = '';
  // start slider animations declared by the demo
  app.ui.playing = app.doc.rows.some((r) => r.slider && r.slider.playing);
}

export function addRow(text = '', over = {}, afterId = null, focus = true) {
  const rows = app.doc.rows;
  const row = mkRow(text, over, rows.length);
  let idx = rows.length;
  if (afterId) { const i = rows.findIndex((r) => r.id === afterId); if (i >= 0) idx = i + 1; }
  rows.splice(idx, 0, row);
  app.ui.selected = row.id;
  if (focus) app.ui.focusId = row.id;
  changed();
  return row.id;
}
export function addTemplate(i) {
  const t = TEMPLATES[i];
  if (!t) return;
  const over = { ...t.over };
  const id = addRow(t.text, over, app.ui.selected);
  app.ui.tab = 'exprs';
  return id;
}
export function removeRow(id, focusPrev = true) {
  const rows = app.doc.rows;
  const i = rows.findIndex((r) => r.id === id);
  if (i < 0) return;
  rows.splice(i, 1);
  if (!rows.length) rows.push(mkRow('', {}, 0));
  const nxt = rows[Math.max(0, i - 1)];
  app.ui.selected = nxt.id;
  if (focusPrev) app.ui.focusId = nxt.id;
  changed();
}
export function duplicateRow(id) {
  const r = findRow(id);
  if (!r) return;
  const copy = JSON.parse(JSON.stringify($state.snapshot(r)));
  copy.id = uid();
  const i = app.doc.rows.findIndex((x) => x.id === id);
  app.doc.rows.splice(i + 1, 0, copy);
  app.ui.selected = copy.id;
  changed();
}
export function moveRow(id, dir) {
  const rows = app.doc.rows;
  const i = rows.findIndex((r) => r.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= rows.length) return;
  const [r] = rows.splice(i, 1);
  rows.splice(j, 0, r);
  changed();
}
export function setText(id, text) {
  const r = findRow(id);
  if (!r) return;
  r.text = text;
  changed('text:' + id);
}
export function patchRow(id, patch, key) {
  const r = findRow(id);
  if (!r) return;
  Object.assign(r, patch);
  changed(key || 'patch:' + id + ':' + Object.keys(patch).join(','));
}
export function toggleOpen(id) {
  const r = findRow(id);
  if (r) r.open = !r.open;
}

// sliders
export function ensureSlider(row, value) {
  if (row.slider) return;
  const m = Math.max(1, Math.abs(value) * 3);
  row.slider = { min: value < 0 ? -m : 0, max: m, step: 0, speed: 0.12, mode: 'loop', playing: false };
  if (value < 0) row.slider.max = m;
}
function sliderDecimals(sl) {
  const step = sl.step > 0 ? sl.step : (sl.max - sl.min) / 400;
  return Math.max(0, Math.min(6, Math.ceil(-Math.log10(step) - 1e-9)));
}
export function setSlider(id, value, { anim = false } = {}) {
  const row = findRow(id);
  const info = app.info[id];
  if (!row || !info || info.kind !== 'slider') return;
  ensureSlider(row, info.value);
  const dec = sliderDecimals(row.slider);
  let v = +value.toFixed(dec);
  if (Object.is(v, -0)) v = 0;
  row.text = `${info.name} = ${v}`;
  engine && engine.markInteractive();
  if (anim) { engine && engine.setDoc(app.doc); } else changed('slider:' + id);
}
export function patchSlider(id, patch) {
  const row = findRow(id);
  if (!row) return;
  ensureSlider(row, 0);
  Object.assign(row.slider, patch);
  changed('sliderCfg:' + id);
}
export function togglePlay(id) {
  const row = findRow(id);
  const info = app.info[id];
  if (!row || !info) return;
  ensureSlider(row, info.value || 0);
  row.slider.playing = !row.slider.playing;
  app.ui.playing = app.doc.rows.some((r) => r.slider && r.slider.playing);
  commit('play:' + id);
}
export function toggleAllAnimation() {
  const sliders = app.doc.rows.filter((r) => app.info[r.id] && app.info[r.id].kind === 'slider');
  if (!sliders.length) { toast('There are no sliders to animate. Add one with  a = 1', 'info'); return; }
  const any = sliders.some((r) => r.slider && r.slider.playing);
  sliders.forEach((r) => { ensureSlider(r, app.info[r.id].value || 0); r.slider.playing = any ? false : true; });
  app.ui.playing = !any;
  toast(any ? 'Animation paused' : 'Animating all sliders', 'info', 1400);
}

// animation loop
let lastT = 0;
const dirs = new Map();
function animFrame(t) {
  requestAnimationFrame(animFrame);
  const dt = Math.min(0.1, (t - lastT) / 1000 || 0);
  lastT = t;
  if (!app.ui.playing) return;
  let any = false;
  for (const row of app.doc.rows) {
    const sl = row.slider;
    const info = app.info[row.id];
    if (!sl || !sl.playing || !info || info.kind !== 'slider') continue;
    any = true;
    const range = sl.max - sl.min;
    let v = info.value;
    let dir = dirs.get(row.id) || 1;
    v += dir * sl.speed * range * dt;
    if (sl.mode === 'loop') { if (v > sl.max) v = sl.min + ((v - sl.min) % range); if (v < sl.min) v = sl.max; }
    else if (sl.mode === 'bounce') {
      if (v > sl.max) { v = sl.max - (v - sl.max); dir = -1; }
      if (v < sl.min) { v = sl.min + (sl.min - v); dir = 1; }
      dirs.set(row.id, dir);
    } else if (v >= sl.max) { v = sl.max; sl.playing = false; }
    if (sl.step > 0 && sl.mode !== 'bounce') v = Math.round(v / sl.step) * sl.step;
    setSlider(row.id, v, { anim: true });
  }
  if (!any) app.ui.playing = false;
}
export function startAnimation() { requestAnimationFrame(animFrame); }

// ---------- scene settings ----------
export function setBound(axis, idx, value) {
  const b = app.doc.bounds[axis];
  const v = Number(value);
  if (!Number.isFinite(v)) return;
  const nb = b.slice(); nb[idx] = v;
  if (!(nb[1] > nb[0])) { toast('Maximum must be larger than minimum', 'warn', 2200); return; }
  app.doc.bounds[axis] = nb;
  const k = ['x', 'y', 'z'].indexOf(axis);
  // keep the clip box inside the bounds
  app.doc.clip.min[k] = Math.max(app.doc.clip.min[k], nb[0]);
  app.doc.clip.max[k] = Math.min(app.doc.clip.max[k], nb[1]);
  if (!app.doc.clip.on) { app.doc.clip.min[k] = nb[0]; app.doc.clip.max[k] = nb[1]; }
  changed('bounds');
}
export function setAllBounds(lo, hi) {
  ['x', 'y', 'z'].forEach((a, k) => { app.doc.bounds[a] = [lo, hi]; app.doc.clip.min[k] = lo; app.doc.clip.max[k] = hi; });
  changed('bounds');
}
export function scaleBounds(f) {
  ['x', 'y', 'z'].forEach((a, k) => {
    const [lo, hi] = app.doc.bounds[a];
    const c = (lo + hi) / 2, h = ((hi - lo) / 2) * f;
    app.doc.bounds[a] = [+(c - h).toPrecision(8), +(c + h).toPrecision(8)];
    app.doc.clip.min[k] = app.doc.bounds[a][0]; app.doc.clip.max[k] = app.doc.bounds[a][1];
  });
  changed('bounds');
}
export function setEqual(v) { app.doc.equal = !!v; changed(); }
export function setView(patch) { Object.assign(app.doc.view, patch); changed('view'); }
export function setTheme(t) { app.doc.theme = t; changed(); }
export function setClip(patch) {
  Object.assign(app.doc.clip, patch);
  changed('clip');
}
export function setClipValue(which, k, v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return;
  app.doc.clip[which][k] = n;
  changed('clip');
}
export function resetClip() {
  const b = app.doc.bounds;
  app.doc.clip.min = [b.x[0], b.y[0], b.z[0]];
  app.doc.clip.max = [b.x[1], b.y[1], b.z[1]];
  changed('clip');
}
export function fitBounds() {
  const meshes = engine ? engine.dataExtent() : null;
  if (!meshes) { toast('Nothing to fit yet — add a surface or curve first', 'warn'); return; }
  const m = 0.06;
  const nb = {};
  ['x', 'y', 'z'].forEach((a, k) => {
    let lo = meshes.min[k], hi = meshes.max[k];
    if (!(hi > lo)) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * m;
    nb[a] = [+(lo - pad).toPrecision(5), +(hi + pad).toPrecision(5)];
  });
  app.doc.bounds = nb;
  resetClip();
  toast('Bounds fitted to the graphs', 'info', 1800);
}
export function setCameraDoc(st) { app.doc.camera = st; scheduleAutosave(); }

// ---------- info publishing (engine -> UI) ----------
const infoCache = new Map();
export function publish(infos, status) {
  const seen = new Set();
  infos.forEach((info, id) => {
    seen.add(id);
    const plain = {
      kind: info.kind, latex: info.latex || '', error: info.error || '', unknown: info.unknown || '', name: info.name || '',
      value: typeof info.value === 'number' ? info.value : undefined, note: info.note || '', deps: info.deps || [], colorError: info.colorError || '',
    };
    const key = JSON.stringify(plain, (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v));
    if (infoCache.get(id) !== key) { infoCache.set(id, key); app.info[id] = plain; }
    if (info.kind === 'slider') {
      const row = findRow(id);
      if (row && !row.slider) ensureSlider(row, info.value);
    }
  });
  for (const id of [...infoCache.keys()]) if (!seen.has(id)) { infoCache.delete(id); delete app.info[id]; }
  const st = {};
  status.forEach((s, id) => { if (seen.has(id)) st[id] = { level: s.level, msg: s.msg, ms: s.ms, busy: !!s.busy }; });
  const sk = JSON.stringify(st);
  if (sk !== publish.last) { publish.last = sk; app.rstatus = st; }
}

// ---------- files ----------
export function docToJson() {
  const d = $state.snapshot(app.doc);
  d.rows.forEach((r) => { delete r.open; });
  if (scene) d.camera = scene.getCameraState();
  return JSON.stringify({ app: APP_ID, version: 1, saved: new Date().toISOString(), doc: d }, null, 2);
}
function safeName(n) { return (n || 'graph').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'graph'; }

export async function saveFile(asNew = false) {
  try {
    const blob = new Blob([docToJson()], { type: 'application/json' });
    const res = await saveBlob(blob, safeName(app.doc.name) + '.pgraph.json', {
      description: 'Penguin Graph 3D document', mime: 'application/json', ext: '.json', handle: asNew ? null : fileHandle,
    });
    if (res.handle) fileHandle = res.handle;
    app.ui.fileName = res.name;
    app.ui.dirty = false;
    toast(res.method === 'picker' ? `Saved “${res.name}”` : (res.note || `Downloaded “${res.name}” to your downloads folder`) + (res.method === 'download' && !caps.secure ? ' (no native file picker over plain http)' : ''), 'ok');
  } catch (e) {
    if (isAbort(e)) { toast('Save cancelled', 'info', 1800); return; }
    toast('Could not save: ' + (e.message || e), 'error', 7000);
  }
}

export function loadFromText(text, name = '') {
  let raw;
  try { raw = JSON.parse(text); } catch (e) { throw new Error('That file is not valid JSON (' + e.message + ').'); }
  const doc = sanitizeDoc(raw);
  fileHandle = null;
  setDocument(doc);
  app.ui.fileName = name;
  app.ui.dialog = '';
  app.ui.playing = app.doc.rows.some((r) => r.slider && r.slider.playing);
  return doc;
}

export async function openFile() {
  try {
    const f = await openTextFile();
    if (!f) { toast('Open cancelled', 'info', 1500); return; }
    loadFromText(f.text, f.name);
    if (f.handle) fileHandle = f.handle;
    toast(`Opened “${f.name}”`, 'ok');
  } catch (e) {
    toast('Could not open file: ' + (e.message || e), 'error', 8000);
  }
}
export async function openDropped(file) {
  try {
    loadFromText(await file.text(), file.name);
    toast(`Opened “${file.name}”`, 'ok');
  } catch (e) {
    toast('Could not open file: ' + (e.message || e), 'error', 8000);
  }
}

export function shareLink() {
  const json = JSON.stringify({ doc: (() => { const d = $state.snapshot(app.doc); delete d.camera; d.rows.forEach((r) => { delete r.open; delete r.id; }); return d; })() });
  const b64 = btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return location.href.split('#')[0] + '#doc=' + b64;
}
export function docFromHash(hash) {
  const m = /doc=([\w-]+)/.exec(hash || '');
  if (!m) return null;
  const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
  const json = decodeURIComponent(escape(atob(b64)));
  return sanitizeDoc(JSON.parse(json));
}
export async function copyShareLink() {
  const link = shareLink();
  const ok = await copyText(link);
  if (ok) toast('Link copied to the clipboard', 'ok');
  else { app.ui.shareText = link; app.ui.dialog = 'share'; }
}

// ---------- exports ----------
export async function exportPng() {
  if (!scene) return;
  try {
    app.ui.busy = 'Rendering PNG…';
    const { scale, transparent } = app.ui.pngOpts;
    const blob = await scene.snapshot({ scale, transparent });
    const res = await saveBlob(blob, safeName(app.doc.name) + '.png', { description: 'PNG image', mime: 'image/png', ext: '.png' });
    toast(res.method === 'picker' ? `Saved “${res.name}”` : `Downloaded “${res.name}” (${Math.round(blob.size / 1024)} KB)`, 'ok');
    app.ui.dialog = '';
  } catch (e) {
    if (isAbort(e)) toast('Export cancelled', 'info', 1500);
    else toast('PNG export failed: ' + (e.message || e), 'error', 7000);
  } finally { app.ui.busy = ''; }
}

export async function exportStl() {
  if (!scene || !engine) return;
  try {
    const meshes = engine.exportMeshes();
    if (!meshes.length) { toast('There is no visible surface to export. STL holds surfaces (explicit, parametric, implicit, tube), not curves, points or fields.', 'warn', 7000); return; }
    app.ui.busy = 'Building STL…';
    await new Promise((r) => setTimeout(r, 30));
    const b = app.doc.bounds, c = app.doc.clip;
    const lo = [b.x[0], b.y[0], b.z[0]], hi = [b.x[1], b.y[1], b.z[1]];
    const clo = lo.map((v, k) => (c.on ? Math.max(v, Math.min(c.min[k], c.max[k])) : v));
    const chi = hi.map((v, k) => (c.on ? Math.min(v, Math.max(c.min[k], c.max[k])) : v));
    const a = scene.toD(clo[0], clo[1], clo[2]), z = scene.toD(chi[0], chi[1], chi[2]);
    const box = [a[0], z[0], a[1], z[1], a[2], z[2]];
    const out = buildStl(meshes.map((m) => ({ positions: m.positions, index: m.index })), (x, y, zz) => scene.toD(x, y, zz), box, Math.max(5, Number(app.ui.stlOpts.size) || 80), app.doc.name);
    if (!out) { toast('Nothing left to export after clipping to the bounds.', 'warn', 6000); return; }
    const res = await saveBlob(out.blob, safeName(app.doc.name) + '.stl', { description: 'STL mesh', mime: 'model/stl', ext: '.stl' });
    toast(`${res.method === 'picker' ? 'Saved' : 'Downloaded'} “${res.name}” — ${out.triangles.toLocaleString()} triangles, ${out.size.map((v) => v.toFixed(1)).join(' × ')} mm`, 'ok', 6000);
    app.ui.dialog = '';
  } catch (e) {
    if (isAbort(e)) toast('Export cancelled', 'info', 1500);
    else toast('STL export failed: ' + (e.message || e), 'error', 7000);
  } finally { app.ui.busy = ''; }
}

// ---------- trace ----------
export function addPinAsPoint(p) {
  const t = `(${fmtNum(p.point[0], 4)}, ${fmtNum(p.point[1], 4)}, ${fmtNum(p.point[2], 4)})`;
  addRow(t, { color: '#ffe27a', label: true, size: 5 }, app.ui.selected, false);
  toast('Added the traced point as an expression', 'ok', 2000);
}

export { DEMOS, TEMPLATES };

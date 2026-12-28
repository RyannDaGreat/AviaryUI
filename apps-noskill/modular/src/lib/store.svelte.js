import { MODULES, defaultParams, newId } from './defs.js';
import { audio } from './audio.js';
import { saveFile, openFile } from './io.js';

export const CABLE_COLORS = ['#ff5d73', '#ffb347', '#ffe066', '#7ee787', '#4de1e8', '#6fa8ff', '#b48cff', '#ff7ad9'];
const AUTOSAVE_KEY = 'penguin-modular:autosave';
const FORMAT = 'penguin-modular';

export const S = $state({
  modules: [],
  cables: [],
  view: { x: 0, y: 0, z: 1 },
  selection: [],
  selCable: null,
  name: 'Untitled patch',
  dirty: false,
  zTop: 1,
  arranging: false,
});

export const UI = $state({
  menu: null,
  palette: false,
  help: false,
  start: true,
  toasts: [],
  audioMode: 'off',
  audioState: 'off',
  audioError: '',
  audioNote: '',
  recording: false,
  recSeconds: 0,
  recResult: null,
  canUndo: false,
  canRedo: false,
  master: 0.9,
  vw: 1000,
  vh: 600,
  keysDown: {},
  midi: { state: 'idle', inputs: [], msg: '' },
  minimap: true,
  fileName: '',
  demo: null,
  qwerty: true,
  kbBase: 60,
  paletteAt: null,
});

class Live {
  levels = $state.raw({});
  st = $state.raw({});
  out = $state.raw([0, 0]);
}
export const live = new Live();

export const sizes = $state({});
export const jacks = $state({});

let fileHandle = null;

// ---------------------------------------------------------------- toasts
let toastId = 0;
export function toast(msg, kind = 'info', ms = 3800) {
  const id = ++toastId;
  UI.toasts.push({ id, msg, kind });
  if (ms) setTimeout(() => { UI.toasts = UI.toasts.filter((t) => t.id !== id); }, ms);
  return id;
}

// ---------------------------------------------------------------- serialisation
const plain = (x) => JSON.parse(JSON.stringify(x));

export function serialize(withView = true) {
  const o = {
    app: FORMAT,
    version: 1,
    name: S.name,
    modules: S.modules.map((m) => ({ id: m.id, type: m.type, x: m.x, y: m.y, params: plain(m.params) })),
    cables: S.cables.map((c) => ({ id: c.id, from: [...c.from], to: [...c.to], color: c.color })),
  };
  if (withView) o.view = { x: S.view.x, y: S.view.y, z: S.view.z };
  return o;
}

function core() {
  return JSON.stringify({
    m: S.modules.map((m) => [m.id, m.type, m.x, m.y, m.params]),
    c: S.cables.map((c) => [c.id, c.from, c.to, c.color]),
  });
}

// ---------------------------------------------------------------- audio sync
export function syncAudio() {
  audio.send({
    t: 'sync',
    modules: S.modules.map((m) => ({ id: m.id, type: m.type, params: plain(m.params) })),
    cables: S.cables.map((c) => ({ id: c.id, from: [...c.from], to: [...c.to] })),
  });
}

// ---------------------------------------------------------------- history
let hist = [];
let hi = -1;
let commitTimer = null;
let saveTimer = null;

function resetHistory() {
  hist = [core()];
  hi = 0;
  UI.canUndo = false; UI.canRedo = false;
}

function amendHistory() { hist[hi] = core(); }

export function commit() {
  if (commitTimer) { clearTimeout(commitTimer); commitTimer = null; }
  const s = core();
  if (hist[hi] === s) return;
  hist.length = hi + 1;
  hist.push(s);
  hi++;
  if (hist.length > 300) { hist.shift(); hi--; }
  UI.canUndo = hi > 0; UI.canRedo = false;
  S.dirty = true;
  scheduleAutosave();
}
function commitSoon() {
  if (commitTimer) clearTimeout(commitTimer);
  commitTimer = setTimeout(commit, 400);
}
function restore(snap) {
  const o = JSON.parse(snap);
  const old = new Map(S.modules.map((m) => [m.id, m]));
  S.modules = o.m.map(([id, type, x, y, params]) => ({ id, type, x, y, params, z: old.get(id)?.z || ++S.zTop }));
  S.cables = o.c.map(([id, from, to, color]) => ({ id, from, to, color }));
  S.selection = S.selection.filter((id) => S.modules.some((m) => m.id === id));
  if (S.selCable && !S.cables.some((c) => c.id === S.selCable)) S.selCable = null;
  syncAudio();
  S.dirty = true;
  scheduleAutosave();
}
export function undo() {
  if (commitTimer) commit();
  if (hi <= 0) return;
  hi--; restore(hist[hi]);
  UI.canUndo = hi > 0; UI.canRedo = true;
}
export function redo() {
  if (commitTimer) commit();
  if (hi >= hist.length - 1) return;
  hi++; restore(hist[hi]);
  UI.canUndo = hi > 0; UI.canRedo = hi < hist.length - 1;
}

function scheduleAutosave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(serialize())); } catch (e) { /* storage full or blocked: not critical */ }
  }, 1200);
}
export function hasAutosave() {
  try { return !!localStorage.getItem(AUTOSAVE_KEY); } catch (e) { return false; }
}
export function loadAutosave() {
  try {
    const t = localStorage.getItem(AUTOSAVE_KEY);
    if (t) { loadPatch(JSON.parse(t), { name: undefined }); return true; }
  } catch (e) { toast('Could not restore the last session: ' + e.message, 'error'); }
  return false;
}

// ---------------------------------------------------------------- modules
export function addModule(type, x, y, params = {}, id) {
  const def = MODULES[type];
  if (!def) throw new Error('Unknown module ' + type);
  const m = { id: id || newId(type), type, x: Math.round(x / 10) * 10, y: Math.round(y / 10) * 10, params: { ...defaultParams(type), ...params }, z: ++S.zTop };
  S.modules.push(m);
  syncAudio();
  commit();
  return m;
}

export function removeModules(ids) {
  if (!ids.length) return;
  const set = new Set(ids);
  S.modules = S.modules.filter((m) => !set.has(m.id));
  S.cables = S.cables.filter((c) => !set.has(c.from[0]) && !set.has(c.to[0]));
  S.selection = S.selection.filter((i) => !set.has(i));
  for (const id of ids) delete sizes[id];
  syncAudio();
  commit();
}

export function selectOnly(ids) { S.selection = ids; S.selCable = null; }
export function bringToFront(id) { const m = S.modules.find((x) => x.id === id); if (m) m.z = ++S.zTop; }

export function moveSelection(starts, dx, dy) {
  for (const s of starts) {
    const m = S.modules.find((x) => x.id === s.id);
    if (m) { m.x = Math.round((s.x + dx) / 10) * 10; m.y = Math.round((s.y + dy) / 10) * 10; }
  }
}

export function setParam(id, k, v) {
  const m = S.modules.find((x) => x.id === id);
  if (!m) return;
  m.params[k] = v;
  audio.send({ t: 'param', id, k, v: Array.isArray(v) ? plain(v) : v });
  commitSoon();
}
export function setArrayItem(id, k, i, v) {
  const m = S.modules.find((x) => x.id === id);
  if (!m) return;
  m.params[k][i] = v;
  audio.send({ t: 'param', id, k, v: plain(m.params[k]) });
  commitSoon();
}
export function setArray(id, k, arr) {
  const m = S.modules.find((x) => x.id === id);
  if (!m) return;
  m.params[k] = arr;
  audio.send({ t: 'param', id, k, v: plain(arr) });
  commitSoon();
}
export function getModule(id) { return S.modules.find((x) => x.id === id); }

// ---------------------------------------------------------------- cables
export function canConnect(fromM, fromP, toM, toP) {
  const a = getModule(fromM), b = getModule(toM);
  if (!a || !b) return false;
  if (!MODULES[a.type].outputs.some((p) => p.id === fromP)) return false;
  if (!MODULES[b.type].inputs.some((p) => p.id === toP)) return false;
  return !S.cables.some((c) => c.from[0] === fromM && c.from[1] === fromP && c.to[0] === toM && c.to[1] === toP);
}
export function connect(fromM, fromP, toM, toP, color) {
  if (!canConnect(fromM, fromP, toM, toP)) return null;
  const used = S.cables.length;
  const c = { id: newId('cable'), from: [fromM, fromP], to: [toM, toP], color: color || CABLE_COLORS[used % CABLE_COLORS.length] };
  S.cables.push(c);
  syncAudio();
  commit();
  return c;
}
export function removeCable(id, doCommit = true) {
  S.cables = S.cables.filter((c) => c.id !== id);
  if (S.selCable === id) S.selCable = null;
  syncAudio();
  if (doCommit) commit();
}
export function setCableColor(id, color) {
  const c = S.cables.find((x) => x.id === id);
  if (c) { c.color = color; commit(); }
}

// ---------------------------------------------------------------- loading / new
export function loadPatch(o, opts = {}) {
  if (!o || !Array.isArray(o.modules)) throw new Error('This file is not a Penguin Modular patch.');
  const mods = [];
  for (const m of o.modules) {
    if (!MODULES[m.type]) { toast(`Skipped unknown module type "${m.type}"`, 'warn'); continue; }
    mods.push({ id: m.id || newId(m.type), type: m.type, x: m.x ?? 0, y: m.y ?? 0, params: { ...defaultParams(m.type), ...(m.params || {}) }, z: ++S.zTop, col: m.col, row: m.row });
  }
  const ids = new Set(mods.map((m) => m.id));
  const cables = (o.cables || []).filter((c) => ids.has(c.from?.[0]) && ids.has(c.to?.[0])).map((c, i) => ({
    id: c.id || newId('cable'), from: [...c.from], to: [...c.to], color: c.color || CABLE_COLORS[i % CABLE_COLORS.length],
  }));
  S.modules = mods;
  S.cables = cables;
  S.selection = [];
  S.selCable = null;
  for (const k in sizes) delete sizes[k];
  for (const k in jacks) delete jacks[k];
  if (opts.name !== undefined || o.name) S.name = opts.name ?? o.name ?? 'Untitled patch';
  if (o.view && !opts.autoArrange) { S.view.x = o.view.x; S.view.y = o.view.y; S.view.z = o.view.z; }
  fileHandle = opts.handle || null;
  UI.fileName = opts.fileName || '';
  UI.demo = opts.demo || null;
  syncAudio();
  audio.send({ t: 'panic' });
  if (opts.fresh) resetHistory(); else commit();
  S.dirty = !!opts.dirty;
  if (opts.autoArrange) arrangeAfterRender(true);
  else if (!o.view) arrangeAfterRender(false);
}

export function newPatch(opts = {}) {
  loadPatch({ modules: [{ type: 'out', x: 600, y: 100 }], cables: [], view: { x: 0, y: 0, z: 1 } }, { name: 'Untitled patch', fresh: !!opts.fresh });
  S.view.x = 60; S.view.y = 60; S.view.z = 1;
  fileHandle = null; UI.fileName = '';
}

// ---------------------------------------------------------------- file save / open
export async function saveToFile(asNew = false) {
  const text = JSON.stringify(serialize(), null, 1);
  const base = (S.name || 'patch').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'patch';
  const res = await saveFile({
    name: UI.fileName && !asNew ? UI.fileName : base + '.penguin.json', text, mime: 'application/json', ext: '.json',
    description: 'Penguin Modular patch', handle: asNew ? null : fileHandle,
  });
  if (!res) return false;
  fileHandle = res.handle || null;
  UI.fileName = res.name;
  S.dirty = false;
  toast(res.method === 'fsa' ? `Saved “${res.name}”` : `Downloaded “${res.name}” (your browser saves it to Downloads)`, 'ok');
  return true;
}

export async function openFromFile() {
  const f = await openFile({ description: 'Penguin Modular patch' });
  if (!f) return false;
  loadFromText(f.text, f.name, f.handle);
  return true;
}

export function loadFromText(text, fileName = '', handle = null) {
  let o;
  try { o = JSON.parse(text); } catch (e) { toast('That file is not valid JSON, so it cannot be a patch.', 'error', 6000); return false; }
  try {
    loadPatch(o, { handle, fileName, name: o.name || fileName.replace(/\.penguin\.json$|\.json$/i, '') });
  } catch (e) { toast(e.message, 'error', 6000); return false; }
  toast(`Opened “${fileName || S.name}”`, 'ok');
  return true;
}

// ---------------------------------------------------------------- clipboard / duplicate
let clip = null;
export function copySelection() {
  const ids = new Set(S.selection);
  if (!ids.size) return false;
  clip = {
    modules: S.modules.filter((m) => ids.has(m.id)).map((m) => ({ type: m.type, oldId: m.id, x: m.x, y: m.y, params: plain(m.params) })),
    cables: S.cables.filter((c) => ids.has(c.from[0]) && ids.has(c.to[0])).map((c) => ({ from: [...c.from], to: [...c.to], color: c.color })),
  };
  return true;
}
export function paste(dx = 50, dy = 50) {
  if (!clip) return;
  const map = new Map();
  const added = [];
  for (const m of clip.modules) {
    const nm = { id: newId(m.type), type: m.type, x: m.x + dx, y: m.y + dy, params: plain(m.params), z: ++S.zTop };
    map.set(m.oldId, nm.id);
    S.modules.push(nm);
    added.push(nm.id);
  }
  for (const c of clip.cables) {
    S.cables.push({ id: newId('cable'), from: [map.get(c.from[0]), c.from[1]], to: [map.get(c.to[0]), c.to[1]], color: c.color });
  }
  S.selection = added;
  syncAudio();
  commit();
  clip.modules.forEach((m) => { m.x += dx; m.y += dy; });
}
export function duplicateSelection() { if (copySelection()) paste(40, 40); }

// ---------------------------------------------------------------- layout helpers
export function moduleRect(m) {
  const s = sizes[m.id];
  return { x: m.x, y: m.y, w: s ? s.w : 180, h: s ? s.h : 200 };
}

export function worldBounds() {
  if (!S.modules.length) return { x: 0, y: 0, w: 800, h: 500 };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of S.modules) {
    const r = moduleRect(m);
    x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function fitView(pad = 50, maxZoom = 1.15) {
  const b = worldBounds();
  const z = Math.max(0.15, Math.min((UI.vw - pad * 2) / b.w, (UI.vh - pad * 2) / b.h, maxZoom));
  S.view.z = z;
  S.view.x = (UI.vw - b.w * z) / 2 - b.x * z;
  S.view.y = (UI.vh - b.h * z) / 2 - b.y * z;
}

export function zoomAt(factor, cx = UI.vw / 2, cy = UI.vh / 2) {
  const v = S.view;
  const z = Math.min(2.5, Math.max(0.12, v.z * factor));
  const k = z / v.z;
  v.x = cx - (cx - v.x) * k;
  v.y = cy - (cy - v.y) * k;
  v.z = z;
}

function measure(id) {
  const el = document.getElementById('mod-' + id);
  return el ? { w: el.offsetWidth, h: el.offsetHeight } : { w: 180, h: 200 };
}

// Pack modules in columns. Uses m.col / m.row hints when given, otherwise lays out by signal-flow depth.
export function arrange(opts = {}) {
  const mods = S.modules;
  if (!mods.length) return;
  const GX = 70, GY = 50;
  const hint = mods.every((m) => m.col !== undefined);
  const col = new Map(), row = new Map();
  if (hint) {
    mods.forEach((m) => { col.set(m.id, m.col); row.set(m.id, m.row ?? 0); });
  } else {
    const succ = new Map(mods.map((m) => [m.id, []]));
    const pred = new Map(mods.map((m) => [m.id, []]));
    for (const c of S.cables) {
      if (!succ.has(c.from[0]) || !succ.has(c.to[0]) || c.from[0] === c.to[0]) continue;
      succ.get(c.from[0]).push(c.to[0]); pred.get(c.to[0]).push(c.from[0]);
    }
    const depth = new Map(), state = new Map();
    const dfs = (id) => {
      state.set(id, 1);
      let d = 0;
      for (const p of pred.get(id)) {
        if (state.get(p) === 1) continue; // back edge
        if (!state.has(p)) dfs(p);
        d = Math.max(d, depth.get(p) + 1);
      }
      depth.set(id, d); state.set(id, 2);
    };
    mods.forEach((m) => { if (!state.has(m.id)) dfs(m.id); });
    const cols = new Map();
    mods.forEach((m) => { const d = depth.get(m.id); if (!cols.has(d)) cols.set(d, []); cols.get(d).push(m); });
    const ys = new Map(mods.map((m) => [m.id, m.y]));
    [...cols.keys()].sort((a, b) => a - b).forEach((d) => {
      const list = cols.get(d);
      const bary = (m) => { const p = pred.get(m.id).filter((q) => row.has(q)); return p.length ? p.reduce((s, q) => s + row.get(q), 0) / p.length : ys.get(m.id) / 300; };
      list.sort((a, b) => bary(a) - bary(b));
      list.forEach((m, i) => { col.set(m.id, d); row.set(m.id, i); });
    });
  }
  const colIds = [...new Set(col.values())].sort((a, b) => a - b);
  let x = 0;
  for (const c of colIds) {
    const list = mods.filter((m) => col.get(m.id) === c).sort((a, b) => row.get(a.id) - row.get(b.id));
    let y = 0, w = 0;
    for (const m of list) {
      const s = measure(m.id);
      sizes[m.id] = s;
      m.x = Math.round(x / 10) * 10; m.y = Math.round(y / 10) * 10;
      y += s.h + GY; w = Math.max(w, s.w);
    }
    x += w + GX;
  }
  mods.forEach((m) => { delete m.col; delete m.row; });
  if (opts.commit) commit();
}

export function arrangeAfterRender(fit = true) {
  S.arranging = true;
  const run = () => {
    arrange();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (fit) fitView();
      S.arranging = false;
      amendHistory();
    }));
  };
  // wait two frames so every module has mounted and measured itself
  requestAnimationFrame(() => requestAnimationFrame(run));
}

// ---------------------------------------------------------------- keyboard notes
export function noteOn(note, vel = 0.8) {
  if (UI.keysDown[note]) return;
  UI.keysDown[note] = true;
  audio.send({ t: 'note', on: true, note, vel });
}
export function noteOff(note) {
  if (!UI.keysDown[note]) return;
  delete UI.keysDown[note];
  audio.send({ t: 'note', on: false, note });
}
export function allNotesOff() {
  for (const n of Object.keys(UI.keysDown)) audio.send({ t: 'note', on: false, note: +n });
  UI.keysDown = {};
}
export function controller(k, v) { audio.send({ t: 'ctl', k, v }); }

// ---------------------------------------------------------------- audio lifecycle
let recTimer = null;

export async function startAudio() {
  UI.audioError = '';
  try {
    audio.onMessage = (m) => {
      if (m.t === 'state') { live.levels = m.levels; live.st = m.st; live.out = m.out; }
      else if (m.t === 'error') { UI.audioError = 'Audio engine error: ' + m.msg; toast('Audio engine error — see the banner', 'error', 6000); }
    };
    audio.onStatus = updateAudioStatus;
    await audio.start();
    syncAudio();
    audio.send({ t: 'master', v: UI.master });
    updateAudioStatus();
    if (audio.mode === 'script') {
      UI.audioNote = window.isSecureContext
        ? 'Running in compatibility mode: the AudioWorklet could not be loaded (' + audio.fallbackReason + '). The same DSP runs on the main thread instead — it works, but busy UI work can make it glitch.'
        : 'Running in compatibility mode: this page is not a secure context (plain http), so the browser hides AudioWorklet. The same DSP runs on the main thread instead — it works, but the UI can make it glitch under load. Serve over https (or open via localhost) for the AudioWorklet engine.';
    } else UI.audioNote = '';
    return true;
  } catch (e) {
    UI.audioError = 'Audio could not start: ' + (e && e.message ? e.message : e);
    toast(UI.audioError, 'error', 8000);
    updateAudioStatus();
    return false;
  }
}
export function updateAudioStatus() {
  UI.audioMode = audio.mode;
  UI.audioState = audio.ctx ? audio.ctx.state : 'off';
}
export async function toggleAudio() {
  if (!audio.ctx) return startAudio();
  if (audio.ctx.state === 'running') await audio.suspend(); else await audio.resume();
}
export function setMaster(v) { UI.master = v; audio.send({ t: 'master', v }); }

export async function toggleRecord() {
  if (!UI.recording) {
    if (!audio.ctx) await startAudio();
    if (!audio.ctx) return;
    UI.recResult = null;
    audio.startRec();
    UI.recording = true; UI.recSeconds = 0;
    recTimer = setInterval(() => { UI.recSeconds = audio.recFrames / audio.sampleRate; }, 200);
  } else {
    clearInterval(recTimer);
    UI.recording = false;
    try {
      const r = await audio.stopRec();
      if (r.frames < 128) { toast('Nothing was recorded (is audio running?)', 'warn'); return; }
      UI.recResult = { url: URL.createObjectURL(r.blob), blob: r.blob, seconds: r.seconds, size: r.blob.size, peak: peakOf(r.L, r.R) };
    } catch (e) { toast('Recording failed: ' + e.message, 'error'); }
  }
}
function peakOf(L, R) {
  let p = 0;
  for (let i = 0; i < L.length; i += 7) { const a = Math.abs(L[i]), b = Math.abs(R[i]); if (a > p) p = a; if (b > p) p = b; }
  return p;
}
export async function saveRecording() {
  const r = UI.recResult;
  if (!r) return;
  const base = (S.name || 'recording').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'recording';
  const res = await saveFile({ name: base + '.wav', blob: r.blob, mime: 'audio/wav', ext: '.wav', description: 'WAV audio' });
  if (res) toast(res.method === 'fsa' ? `Saved ${res.name}` : `Downloaded ${res.name}`, 'ok');
}
export function discardRecording() {
  if (UI.recResult) URL.revokeObjectURL(UI.recResult.url);
  UI.recResult = null;
}

// ---------------------------------------------------------------- cable-dragging state (shared by Rack, Cables, Jack)
export const DRAG = $state({ active: false, from: null, x: 0, y: 0, snap: null, color: '' });
export const MENU = $state({ cable: null, x: 0, y: 0, module: null });

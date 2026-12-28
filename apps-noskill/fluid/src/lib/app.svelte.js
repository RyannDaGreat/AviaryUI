// Application controller: reactive state + glue between UI, sim, history and files.
import { FluidSim, rainbowHex } from './fluid.js';
import { defaultParams, applyParams, clone, sanitizeParams, hexToLinear, BUILTIN_PRESETS, deepMerge } from './params.js';
import { SCENES, sceneById } from './scenes.js';
import { saveBlob, pickFile, packScene, unpackScene, stamp, hasPicker } from './io.js';

export const TOOLS = [
  { id: 'ink', name: 'Ink', key: 'I', hint: 'Subtractive pigment that builds up and sinks' },
  { id: 'dye', name: 'Mix dye', key: 'D', hint: 'Colour-mixing dye: blends with whatever it touches' },
  { id: 'smoke', name: 'Smoke', key: 'S', hint: 'Lit, self-shadowing smoke' },
  { id: 'fire', name: 'Fire', key: 'F', hint: 'Hot gas that rises, glows and turns to smoke' },
  { id: 'glow', name: 'Glow', key: 'G', hint: 'Light-emitting dye (adds like light)' },
  { id: 'stir', name: 'Stir', key: 'T', hint: 'Drag the fluid around with force' },
  { id: 'wall', name: 'Walls', key: 'W', hint: 'Draw solid obstacles the fluid flows around' },
  { id: 'eraser', name: 'Eraser', key: 'E', hint: 'Remove dye (or walls)' },
];
const EMITTER_TOOLS = new Set(['ink', 'dye', 'smoke', 'fire', 'glow']);
export const canEmit = (t) => EMITTER_TOOLS.has(t);

export const QUALITY = {
  Low: { sim: 96, dye: 512 },
  Medium: { sim: 160, dye: 1024 },
  High: { sim: 256, dye: 1536 },
  Ultra: { sim: 384, dye: 2048 },
};

const initialRes = () => {
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return coarse ? QUALITY.Medium : QUALITY.High;
};

export const app = $state({
  params: defaultParams(),
  brush: {
    tool: 'ink', size: 18, flow: 0.8, hard: 0.2, color: '#ff6a3d', rainbow: false,
    pressureSize: true, pressureFlow: false, eraseMode: 'dye', emitter: false,
  },
  ui: { panel: true, tab: 'brush', menu: '', start: true, help: false, hidden: false, dialog: '', toast: null, error: '', showStats: true, secureNote: false },
  sceneId: '', sceneName: '',
  paused: false, recording: false, recSecs: 0, lastRecording: false,
  canUndo: false, canRedo: false, undoLabel: '', redoLabel: '',
  fps: 0, renderer: '', secure: true, picker: false,
  userPresets: [],
  emitterCount: 0,
  importInfo: { name: '', w: 0, h: 0, mode: 0, fit: 'contain', amount: 1, replace: false },
  simInfo: '',
});

let sim = null;
let canvas = null;
let overlay = null;
let octx = null;
let sceneState = {};
let raf = 0;
let toastTimer = 0;
const pointers = new Map();
let hover = null;
let pendingAction = null;
let actionCount = 0;
const undoStack = [];
const redoStack = [];
let lastParamsJson = '';
let pendingImage = null;
let recorder = null;
let recChunks = [];
let recTimer = 0;
let lastRecordingBlob = null;
let hue = 0;
let restartScene = false;

export const getSim = () => sim;
export const getPendingImage = () => pendingImage;

// ---------------- toasts ----------------
export function toast(msg, kind = 'info', action = null) {
  app.ui.toast = { msg, kind, action, id: Math.random() };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { app.ui.toast = null; }, action ? 9000 : kind === 'error' ? 7000 : 3600);
}

// ---------------- init ----------------
export function initApp(cv, ov) {
  canvas = cv; overlay = ov; octx = ov.getContext('2d');
  app.secure = window.isSecureContext !== false;
  app.picker = hasPicker();
  loadUserPresets();
  if (window.innerWidth < 760) app.ui.panel = false;
  try {
    const r = initialRes();
    app.params.res.sim = r.sim; app.params.res.dye = r.dye;
    sim = new FluidSim(canvas, app.params);
  } catch (e) {
    app.ui.error = e.message || String(e);
    app.ui.start = false;
    console.error(e);
    return false;
  }
  app.renderer = sim.rendererName;
  if (sim.software) {
    app.params.res.sim = QUALITY.Low.sim; app.params.res.dye = QUALITY.Low.dye;
  }
  sim.onLost = () => { toast('The graphics context was lost. Trying to recover…', 'error'); };
  sim.onRestored = () => { location.reload(); };
  sim.resize(true);
  attachInput();
  const ro = new ResizeObserver(() => { clearTimeout(initApp._t); initApp._t = setTimeout(handleResize, 120); });
  ro.observe(canvas);
  window.__pf = {
    app, sim, loadScene, commit: commitParams, step: (n = 1, dt = 1 / 60) => sim.stepFixed(n, dt), undo, redo,
    stopLoop: () => cancelAnimationFrame(raf),
    startLoop: () => { cancelAnimationFrame(raf); last = 0; raf = requestAnimationFrame(frame); },
  };
  loadScene('galaxy', { silent: true });
  last = 0;
  raf = requestAnimationFrame(frame);
  if (!app.secure) {
    app.ui.secureNote = true;
  }
  return true;
}

function handleResize() {
  if (!sim) return;
  if (sim.resize()) updateSimInfo();
}
function updateSimInfo() {
  if (!sim) return;
  app.simInfo = `${sim.simW}×${sim.simH} sim · ${sim.dyeW}×${sim.dyeH} dye · ${canvas.width}×${canvas.height} px`;
}

// ---------------- main loop ----------------
let last = 0;
let fpsAcc = 0, fpsN = 0, fpsT = 0, slowT = 0, slowHinted = false;
function frame(ts) {
  raf = requestAnimationFrame(frame);
  if (!sim) return;
  const dt = last ? Math.min((ts - last) / 1000, 0.1) : 1 / 60;
  last = ts;
  try {
    processPointers(dt);
    sim.advance(dt);
    if (restartScene) { restartScene = false; loadScene(app.sceneId, { silent: true, keepHistory: true }); }
    drawOverlay();
  } catch (e) {
    console.error(e);
    cancelAnimationFrame(raf);
    app.ui.error = 'Rendering stopped: ' + (e.message || e);
    return;
  }
  fpsAcc += dt; fpsN++; fpsT += dt;
  if (fpsT >= 0.5) {
    app.fps = Math.round(fpsN / fpsAcc);
    fpsAcc = 0; fpsN = 0; fpsT = 0;
    if (!app.ui.start && app.fps < 28 && !app.paused) slowT += 0.5; else slowT = Math.max(0, slowT - 0.5);
    if (slowT > 6 && !slowHinted && app.params.res.dye > QUALITY.Low.dye) {
      slowHinted = true;
      toast('Running slowly on this device.', 'warn', { label: 'Lower quality', fn: () => setQuality(nextLower()) });
    }
  }
}
function nextLower() {
  const names = Object.keys(QUALITY);
  const cur = names.findIndex((n) => QUALITY[n].dye >= app.params.res.dye);
  return names[Math.max(0, (cur < 0 ? names.length : cur) - 1)];
}

// ---------------- history ----------------
const MAX_BYTES = 260e6;
function stackBytes() { let b = 0; for (const e of undoStack) b += e.bytes || 0; for (const e of redoStack) b += e.bytes || 0; return b; }
function refreshFlags() {
  app.canUndo = undoStack.length > 0; app.canRedo = redoStack.length > 0;
  app.undoLabel = app.canUndo ? undoStack[undoStack.length - 1].label : '';
  app.redoLabel = app.canRedo ? redoStack[redoStack.length - 1].label : '';
  app.emitterCount = sim ? sim.emitters.length : 0;
}
function captureGpu(label) {
  const gpu = sim.snapshot();
  return { kind: 'gpu', label, gpu, emitters: clone(sim.emitters), bytes: gpu.bytes };
}
function captureParams(label, json) {
  return { kind: 'params', label, params: JSON.parse(json || JSON.stringify(app.params)), bytes: 0 };
}
function freeEntry(e) { if (e && e.gpu) sim.freeSnapshot(e.gpu); }
function applyEntry(e) {
  if (e.kind === 'gpu') {
    sim.restore(e.gpu);
    sim.emitters = clone(e.emitters);
  } else {
    applyParams(app.params, e.params);
    sim.resize();
    lastParamsJson = JSON.stringify(app.params);
  }
}
function pushUndo(e) {
  undoStack.push(e);
  while (redoStack.length) freeEntry(redoStack.pop());
  while (undoStack.length > 1 && (stackBytes() > MAX_BYTES || undoStack.length > 40)) freeEntry(undoStack.shift());
  refreshFlags();
}
export function resetHistory() {
  while (undoStack.length) freeEntry(undoStack.pop());
  while (redoStack.length) freeEntry(redoStack.pop());
  lastParamsJson = JSON.stringify(app.params);
  refreshFlags();
}
export function undo() {
  if (!sim || pointers.size) return;
  commitParams();
  const e = undoStack.pop();
  if (!e) { toast('Nothing to undo'); return; }
  const r = e.kind === 'gpu' ? captureGpu(e.label) : captureParams(e.label);
  applyEntry(e); freeEntry(e);
  redoStack.push(r);
  refreshFlags();
  toast(`Undo: ${e.label}`);
}
export function redo() {
  if (!sim || pointers.size) return;
  const e = redoStack.pop();
  if (!e) { toast('Nothing to redo'); return; }
  const u = e.kind === 'gpu' ? captureGpu(e.label) : captureParams(e.label);
  applyEntry(e); freeEntry(e);
  undoStack.push(u);
  refreshFlags();
  toast(`Redo: ${e.label}`);
}
// record a settings change (call on slider release / select change)
export function commitParams(label = 'Change settings') {
  if (!sim) return;
  const now = JSON.stringify(app.params);
  if (now === lastParamsJson) return;
  undoStack.push(captureParams(label, lastParamsJson));
  while (redoStack.length) freeEntry(redoStack.pop());
  lastParamsJson = now;
  refreshFlags();
}
function beginAction(label) {
  if (actionCount++ === 0) pendingAction = captureGpu(label);
}
function endAction() {
  if (--actionCount > 0) return;
  actionCount = 0;
  if (pendingAction) { pushUndo(pendingAction); pendingAction = null; }
}
export function runAction(label, fn) {
  beginAction(label);
  try { fn(); } finally { endAction(); }
}

// ---------------- scenes ----------------
export function loadScene(id, opts = {}) {
  const sc = sceneById(id);
  if (!sc || !sim) return;
  const res = { ...app.params.res };
  applyParams(app.params, sc.params);
  Object.assign(app.params.res, res);
  sim.resize(true);
  sim.clearFields({ dye: true, vel: true, walls: true });
  sim.emitters = clone(sc.emitters || []);
  sim.time = 0;
  sceneState = {};
  sim.update = sc.update ? (s, t, dt) => { if (sc.update(s, t, dt, sceneState) === 'restart') restartScene = true; } : null;
  sim.paused = false; app.paused = false;
  if (sc.setup) sc.setup(sim, sceneState);
  const t0 = performance.now();
  const n = sim.software ? Math.min(sc.warm || 0, 20) : sc.warm || 0;
  for (let i = 0; i < n; i++) {
    sim.step(1 / 60);
    if (performance.now() - t0 > 2500) break;
  }
  sim.time = Math.max(sim.time, 0);
  app.sceneId = sc.id; app.sceneName = sc.name;
  if (!opts.keepHistory) resetHistory();
  updateSimInfo();
  refreshFlags();
  if (!opts.silent) toast(`${sc.name}: ${sc.blurb}`);
}

export function newCanvas() { loadScene('blank'); }

export function clearAll(walls = false) {
  runAction('Clear', () => sim.clearFields({ dye: true, vel: true, walls }));
  toast(walls ? 'Cleared fluid and walls' : 'Cleared fluid (walls kept)');
}
export function clearEmitters() {
  if (!sim.emitters.length) { toast('No emitters to remove'); return; }
  runAction('Remove emitters', () => { sim.emitters = []; });
}
export function togglePause() { sim.paused = !sim.paused; app.paused = sim.paused; }
export function stepOnce() { sim.paused = true; app.paused = true; sim.step(1 / 60); }

// ---------------- parameters / presets ----------------
export function setQuality(name) {
  const q = QUALITY[name];
  if (!q) return;
  app.params.res.sim = q.sim; app.params.res.dye = q.dye;
  sim.resize(true);
  updateSimInfo();
  commitParams('Change quality');
  toast(`Quality: ${name} (${q.sim} sim / ${q.dye} dye)`);
}
export function applyResolution() { sim.resize(true); updateSimInfo(); }
export function applyRenderScale() { sim.resizeCanvas(); updateSimInfo(); }

export function applyPreset(p, label = 'Load preset') {
  const keepRes = { ...app.params.res };
  const clean = sanitizeParams({ sim: { ...app.params.sim, ...(p.sim || {}) }, look: { ...app.params.look, ...(p.look || {}) } });
  Object.assign(app.params.sim, clean.sim);
  Object.assign(app.params.look, clean.look);
  Object.assign(app.params.res, keepRes);
  sim.resize();
  commitParams(label);
  toast(`Preset applied: ${p.name || 'preset'}`);
}
const LS_KEY = 'penguin-fluid-presets-v1';
function loadUserPresets() {
  try {
    const arr = JSON.parse(localStorage.getItem(LS_KEY) || '[]');
    app.userPresets = Array.isArray(arr) ? arr.filter((p) => p && typeof p.name === 'string') : [];
  } catch { app.userPresets = []; }
}
function persistPresets() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(app.userPresets)); return true; }
  catch (e) { toast('Could not store presets in this browser (storage blocked). Use "Export preset file" instead.', 'error'); return false; }
}
export function saveUserPreset(name) {
  name = (name || '').trim().slice(0, 40) || `Preset ${app.userPresets.length + 1}`;
  const entry = { name, sim: clone(app.params.sim), look: clone(app.params.look) };
  const i = app.userPresets.findIndex((p) => p.name === name);
  if (i >= 0) app.userPresets[i] = entry; else app.userPresets.push(entry);
  if (persistPresets()) toast(`Preset “${name}” saved in this browser`);
}
export function deleteUserPreset(name) {
  app.userPresets = app.userPresets.filter((p) => p.name !== name);
  persistPresets();
}
export async function exportPresetFile() {
  const data = { format: 'penguin-fluid-preset', version: 1, name: app.sceneName || 'preset', sim: clone(app.params.sim), look: clone(app.params.look) };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const r = await saveBlob(blob, `penguin-preset-${stamp()}.pfpreset.json`, 'Penguin Fluid preset', { 'application/json': ['.json'] });
  reportSave(r, 'Preset');
}
export function importPresetFile() {
  pickFile(['.json', '.pfpreset'], 'Penguin Fluid preset', { 'application/json': ['.json', '.pfpreset'] }).then(async (f) => {
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!d || d.format !== 'penguin-fluid-preset') throw new Error('Not a Penguin Fluid preset file.');
      applyPreset({ name: d.name || f.name, sim: d.sim, look: d.look });
    } catch (e) { toast(`Could not load preset: ${e.message}`, 'error'); }
  });
}
function reportSave(r, what) {
  if (r.cancelled) toast('Save cancelled');
  else if (r.method === 'picker') toast(`${what} saved to ${r.name}`, 'ok');
  else toast(`${what} downloaded as ${r.name} (check your downloads folder)`, 'ok');
}

// ---------------- scene files ----------------
export async function saveScene() {
  try {
    sim.render();
    const f = sim.exportFields();
    const header = {
      format: 'penguin-fluid-scene', version: 1, name: app.sceneName || 'Untitled', sceneId: app.sceneId,
      saved: new Date().toISOString(), time: sim.time, aspect: sim.aspect,
      params: clone(app.params), emitters: clone(sim.emitters),
    };
    const blob = await packScene(header, f);
    const r = await saveBlob(blob, `penguin-scene-${stamp()}.pfluid`, 'Penguin Fluid scene', { 'application/octet-stream': ['.pfluid'] });
    reportSave(r, 'Scene');
  } catch (e) { console.error(e); toast(`Could not save scene: ${e.message}`, 'error'); }
}
export function openScene() {
  pickFile(['.pfluid'], 'Penguin Fluid scene', { 'application/octet-stream': ['.pfluid'] }).then(async (f) => {
    if (!f) return;
    try {
      const { header, fields } = await unpackScene(f);
      if (header.format !== 'penguin-fluid-scene') throw new Error('Not a Penguin Fluid scene file.');
      const res = { ...app.params.res };
      const clean = sanitizeParams(header.params);
      applyParams(app.params, clean);
      Object.assign(app.params.res, res);
      sim.resize(true);
      sim.importFields(fields);
      sim.emitters = sanitizeEmitters(header.emitters);
      sim.time = Number.isFinite(header.time) ? header.time : 0;
      const sc = sceneById(header.sceneId);
      sceneState = { next: 0 };
      sim.update = sc && sc.update ? (s, t, dt) => { if (sc.update(s, t, dt, sceneState) === 'restart') restartScene = true; } : null;
      app.sceneId = sc ? sc.id : 'blank'; app.sceneName = String(header.name || f.name).slice(0, 60);
      sim.paused = false; app.paused = false;
      resetHistory();
      app.ui.start = false;
      toast(`Loaded scene “${app.sceneName}”`, 'ok');
    } catch (e) { console.error(e); toast(`Could not open scene: ${e.message}`, 'error'); }
  });
}
const E_TOOLS = new Set(['ink', 'dye', 'smoke', 'fire', 'glow', 'force', 'swirl', 'inflow']);
function sanitizeEmitters(arr) {
  if (!Array.isArray(arr)) return [];
  const num = (v, d, a, b) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
  return arr.slice(0, 64).filter((e) => e && E_TOOLS.has(e.tool)).map((e) => {
    const o = {
      tool: e.tool, x: num(e.x, 0.5, -0.5, 1.5), y: num(e.y, 0.5, -0.5, 1.5), r: num(e.r, 0.04, 0.002, 0.3),
      amount: num(e.amount, 1, 0, 10), noise: num(e.noise, 0, 0, 1),
    };
    if (typeof e.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(e.color)) o.color = e.color;
    for (const k of ['fx', 'fy', 'swirl', 'jitter', 'period', 'duty', 'offset', 'hard', 'density']) if (Number.isFinite(e[k])) o[k] = e[k];
    if (e.rainbow) o.rainbow = true;
    if (Array.isArray(e.push) && e.push.length === 2 && e.push.every(Number.isFinite)) o.push = e.push;
    return o;
  });
}

// ---------------- image import ----------------
export async function loadImageFile(file) {
  try {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    await img.decode();
    pendingImage = img;
    app.importInfo = { name: file.name, w: img.naturalWidth, h: img.naturalHeight, mode: 0, fit: 'contain', amount: 1, replace: false };
    app.ui.dialog = 'import';
  } catch (e) { toast('Could not read that image. Try PNG, JPEG, WebP or SVG.', 'error'); }
}
export function pickImage() {
  pickFile(['image/*', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.bmp'], 'Image', { 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.bmp'] })
    .then((f) => { if (f) loadImageFile(f); });
}
export function confirmImport() {
  const info = app.importInfo;
  if (!pendingImage) return;
  const img = pendingImage;
  const amt = info.mode === 0 ? 1.0 * info.amount : info.mode === 1 ? 1.6 * info.amount : 1.8 * info.amount;
  runAction('Import image', () => sim.importImage(img, { mode: info.mode, fit: info.fit, amount: amt, replace: info.replace }));
  app.ui.dialog = '';
  app.ui.start = false;
  if (info.mode === 1 && app.params.look.glow < 0.5) app.params.look.glow = 1;
  toast(`Imported ${info.name}`, 'ok');
}

// ---------------- export (PNG / video) ----------------
export function snapshotPNG() {
  sim.render();
  canvas.toBlob(async (blob) => {
    if (!blob) { toast('Snapshot failed (canvas could not be read).', 'error'); return; }
    const r = await saveBlob(blob, `penguin-fluid-${stamp()}.png`, 'PNG image', { 'image/png': ['.png'] });
    reportSave(r, 'Snapshot');
  }, 'image/png');
}
export function toggleRecord() {
  if (app.recording) return stopRecord();
  if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
    toast('Video recording is not supported by this browser (needs MediaRecorder).', 'error');
    return;
  }
  const types = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const mime = types.find((t) => MediaRecorder.isTypeSupported(t));
  if (!mime) { toast('This browser cannot record WebM video.', 'error'); return; }
  try {
    const stream = canvas.captureStream(60);
    recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 14e6 });
  } catch (e) { toast(`Could not start recording: ${e.message}`, 'error'); return; }
  recChunks = [];
  recorder.ondataavailable = (e) => { if (e.data && e.data.size) recChunks.push(e.data); };
  recorder.start(250);
  app.recording = true; app.recSecs = 0;
  recTimer = setInterval(() => { app.recSecs++; }, 1000);
  toast('Recording… press Shift+R or the red button to stop', 'info');
}
export function stopRecord() {
  if (!recorder) return;
  clearInterval(recTimer);
  // start the save picker inside the user gesture (before the async data flush)
  const name = `penguin-fluid-${stamp()}.webm`;
  let handleP = null;
  if (hasPicker()) {
    handleP = window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'WebM video', accept: { 'video/webm': ['.webm'] } }] })
      .catch((e) => ({ failed: e }));
  }
  const rec = recorder; recorder = null;
  app.recording = false;
  rec.onstop = async () => {
    const blob = new Blob(recChunks, { type: 'video/webm' });
    recChunks = [];
    lastRecordingBlob = blob; app.lastRecording = true;
    if (!blob.size) { toast('The recording was empty.', 'error'); return; }
    let r;
    if (handleP) {
      const h = await handleP;
      if (h && !h.failed) {
        try { const w = await h.createWritable(); await w.write(blob); await w.close(); r = { ok: true, method: 'picker', name: h.name }; }
        catch (e) { r = await saveBlob(blob, name, 'WebM video', { 'video/webm': ['.webm'] }); }
      } else if (h && h.failed && h.failed.name === 'AbortError') r = { cancelled: true };
      else r = await saveBlob(blob, name, 'WebM video', { 'video/webm': ['.webm'] });
    } else r = await saveBlob(blob, name, 'WebM video', { 'video/webm': ['.webm'] });
    if (r.cancelled) toast('Recording kept in memory — use File ▸ Save last recording', 'warn');
    else reportSave(r, `Video (${(blob.size / 1e6).toFixed(1)} MB)`);
  };
  rec.stop();
}
export async function saveLastRecording() {
  if (!lastRecordingBlob) { toast('No recording yet'); return; }
  const r = await saveBlob(lastRecordingBlob, `penguin-fluid-${stamp()}.webm`, 'WebM video', { 'video/webm': ['.webm'] });
  reportSave(r, 'Video');
}

// ---------------- UI helpers ----------------
export function selectTool(id) {
  app.brush.tool = id;
  if (!canEmit(id)) app.brush.emitter = false;
}
export function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => toast('Fullscreen was blocked by the browser.', 'warn'));
}
export function adjustSize(f) { app.brush.size = Math.round(Math.min(100, Math.max(2, app.brush.size * f + (f > 1 ? 1 : -1)))); }

// ---------------- brushes / pointers ----------------
function brushRadius(pr) {
  const b = app.brush;
  return b.size * 0.0016 * (b.pressureSize ? 0.3 + 0.7 * pr : 1);
}
function brushColor() {
  const b = app.brush;
  return b.rainbow ? hexToLinear(rainbowHex(hue)) : hexToLinear(b.color);
}
function uvOf(e) {
  const r = canvas.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height];
}
const prOf = (e) => (e.pointerType === 'pen' ? Math.max(0.05, e.pressure || 0.5) : 1);

function attachInput() {
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    if (app.ui.start) return;
    e.preventDefault();
    app.ui.menu = '';
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    const p = uvOf(e);
    const tool = app.brush.tool;
    if (app.brush.emitter && canEmit(tool)) { placeEmitter(p); return; }
    if (pointers.size === 0) beginAction(`Paint (${tool})`);
    const pr = prOf(e);
    pointers.set(e.pointerId, { cur: p, last: p, pr, queue: [{ p, pr }], type: e.pointerType, fresh: true });
    hover = { p, type: e.pointerType };
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = uvOf(e);
    hover = { p, type: e.pointerType };
    const st = pointers.get(e.pointerId);
    if (!st) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ce of evs.length ? evs : [e]) st.queue.push({ p: uvOf(ce), pr: prOf(ce) });
    st.cur = p; st.pr = prOf(e);
  });
  const up = (e) => {
    if (e.type === 'pointerleave') { if (e.pointerType === 'mouse') hover = null; return; }
    if (pointers.delete(e.pointerId) && pointers.size === 0) endAction();
    if (e.pointerType !== 'mouse') hover = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', up);
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const p = uvOf(e);
    removeEmitterNear(p);
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); adjustSize(e.deltaY < 0 ? 1.1 : 0.9); }, { passive: false });
}

function placeEmitter(p) {
  const b = app.brush;
  const tool = b.tool;
  const amt = { ink: 0.35, dye: 0.5, smoke: 0.6, fire: 1.1, glow: 0.4 }[tool] * (0.4 + b.flow);
  const e = { tool, x: p[0], y: p[1], r: brushRadius(1), amount: amt, noise: tool === 'fire' ? 0.7 : tool === 'smoke' ? 0.35 : 0.15, hard: b.hard };
  if (tool !== 'fire' && tool !== 'smoke') { e.color = b.color; if (b.rainbow) e.rainbow = true; }
  if (tool === 'fire') e.push = [0, 0.2];
  if (tool === 'smoke') e.push = [0, 0.1];
  runAction('Add emitter', () => { sim.emitters.push(e); });
  toast(`Emitter placed (${tool}). Right-click it to remove.`);
}
function removeEmitterNear(p) {
  let best = -1, bd = 0.07;
  sim.emitters.forEach((e, i) => {
    const d = Math.hypot((e.x - p[0]) * sim.aspect, e.y - p[1]);
    if (d < bd) { bd = d; best = i; }
  });
  if (best >= 0) runAction('Remove emitter', () => { sim.emitters.splice(best, 1); });
}

function processPointers(dt) {
  if (!pointers.size) return;
  const b = app.brush;
  const tool = b.tool;
  const aspect = sim.aspect;
  for (const st of pointers.values()) {
    let pts = st.queue;
    st.queue = [];
    const held = pts.length === 0;
    if (held) pts = [{ p: st.cur, pr: st.pr }];
    // decimate
    if (pts.length > 8) { const k = pts.length / 8; pts = Array.from({ length: 8 }, (_, i) => pts[Math.min(pts.length - 1, Math.floor((i + 1) * k) - 1)]); }
    const path = [st.last, ...pts.map((q) => q.p)];
    const last = pts[pts.length - 1];
    if (b.rainbow) hue = (hue + dt * 0.12) % 1;
    const radius = brushRadius(last.pr);
    const flowBase = b.flow * (b.pressureFlow ? 0.25 + 0.75 * last.pr : 1);
    if (tool === 'stir') {
      const a = path[0], z = path[path.length - 1];
      const v = [((z[0] - a[0]) * aspect) / dt, (z[1] - a[1]) / dt];
      const sp = Math.hypot(v[0], v[1]);
      const k = sp > 3 ? 3 / sp : 1;
      if (sp > 1e-3) sim.applyTool('stir', a, z, { dt, radius, flow: b.flow * 1.5, vel: [v[0] * k, v[1] * k], hard: 0 });
    } else {
      let total = 0;
      const lens = [];
      for (let i = 1; i < path.length; i++) { const l = Math.hypot((path[i][0] - path[i - 1][0]) * aspect, path[i][1] - path[i - 1][1]); lens.push(l); total += l; }
      const gain = Math.min(3, 1 + (0.5 * total) / radius);
      const col = brushColor();
      for (let i = 1; i < path.length; i++) {
        const share = path.length === 2 ? 1 : (lens[i - 1] + radius * 0.25) / (total + radius * 0.25 * lens.length);
        sim.applyTool(tool, path[i - 1], path[i], {
          dt, radius, flow: flowBase * gain * share, hard: tool === 'wall' ? 1 : b.hard, color: col, eraseMode: b.eraseMode,
          noise: tool === 'fire' ? 0.5 : tool === 'smoke' ? 0.25 : 0, push: tool === 'fire' ? [0, 0.1] : tool === 'smoke' ? [0, 0.04] : null,
        });
      }
    }
    st.last = last.p;
    st.fresh = false;
  }
}

function drawOverlay() {
  if (!overlay) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(overlay.clientWidth * dpr), h = Math.round(overlay.clientHeight * dpr);
  if (overlay.width !== w || overlay.height !== h) { overlay.width = w; overlay.height = h; }
  octx.clearRect(0, 0, w, h);
  if (app.ui.start || app.ui.hidden && !pointers.size) return;
  const H = overlay.clientHeight * dpr, W = overlay.clientWidth * dpr;
  const ring = (p, r, col, dash) => {
    octx.beginPath();
    octx.arc(p[0] * W, (1 - p[1]) * H, Math.max(2, r * H), 0, Math.PI * 2);
    octx.strokeStyle = col; octx.lineWidth = 1.5 * dpr; octx.setLineDash(dash || []);
    octx.stroke();
  };
  if (app.brush.emitter || app.ui.menu === 'emitters') {
    for (const e of sim.emitters) {
      ring([e.x, e.y], e.r, 'rgba(255,255,255,0.55)', [4 * dpr, 4 * dpr]);
      octx.beginPath(); octx.arc(e.x * W, (1 - e.y) * H, 3 * dpr, 0, 6.3); octx.fillStyle = e.color || '#ffb13b'; octx.fill();
    }
  }
  const tool = app.brush.tool;
  const cols = { wall: 'rgba(160,190,255,0.9)', eraser: 'rgba(255,120,120,0.9)' };
  const col = cols[tool] || 'rgba(255,255,255,0.8)';
  if (hover && (hover.type === 'mouse' || pointers.size) && !app.ui.menu) {
    ring(hover.p, brushRadius(1), col);
  }
  for (const [, st] of pointers) ring(st.cur, brushRadius(st.pr), col);
}

// ---------------- keyboard ----------------
export function onKey(e) {
  const t = e.target;
  const typing = t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'color', 'button'].includes(t.type)));
  if (e.key === 'Escape') {
    if (app.ui.dialog) { app.ui.dialog = ''; return; }
    if (app.ui.help) { app.ui.help = false; return; }
    if (app.ui.menu) { app.ui.menu = ''; return; }
    if (app.ui.start && app.sceneId) { app.ui.start = false; return; }
    return;
  }
  if (typing) return;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (mod) {
    if (k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (k === 'y') { e.preventDefault(); redo(); }
    else if (k === 's') { e.preventDefault(); saveScene(); }
    else if (k === 'o') { e.preventDefault(); openScene(); }
    return;
  }
  if (e.altKey) return;
  if (app.ui.start) return;
  const tool = TOOLS.find((x) => x.key.toLowerCase() === k);
  if (tool && !e.shiftKey) { selectTool(tool.id); return; }
  if (k >= '1' && k <= '8') { selectTool(TOOLS[+k - 1].id); return; }
  switch (e.key) {
    case ' ': e.preventDefault(); togglePause(); break;
    case '.': stepOnce(); break;
    case '[': adjustSize(0.85); break;
    case ']': adjustSize(1.18); break;
    case 'c': case 'C': if (e.shiftKey) clearAll(true); else clearAll(false); break;
    case 'p': case 'P': snapshotPNG(); break;
    case 'R': toggleRecord(); break;
    case 'h': case 'H': app.ui.hidden = !app.ui.hidden; break;
    case 'Tab': e.preventDefault(); app.ui.panel = !app.ui.panel; break;
    case '?': case '/': app.ui.help = !app.ui.help; break;
    case 'm': case 'M': app.ui.start = true; break;
    case 'x': case 'X': app.brush.emitter = canEmit(app.brush.tool) ? !app.brush.emitter : false; break;
    case 'r': app.brush.rainbow = !app.brush.rainbow; break;
    case 'F': toggleFullscreen(); break;
    case 'i': break;
  }
}

export { SCENES, BUILTIN_PRESETS };

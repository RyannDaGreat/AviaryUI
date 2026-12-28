// Central reactive application state and the editing / transport actions.
import {
  newProject, newTrack, newClip, cloneClip, addSource, SRC, Source, registerSource,
  clipEnd, projectLength, trackChannels, deleteRange, copyRange, insertClips, splitTrackAt,
  trimTrack, renderRange, shiftLabels, collectSourceIds, gcSources, deepCopy, uid, sortClips,
} from './project.js';
import * as AE from './audio.js';
import { EFFECTS } from './dsp/effects.js';
import { runEffectAsync, noiseProfileAsync } from './dspclient.js';
import { secureInfo } from './files.js';
import * as RecMod from './record.js';
import * as RecoveryMod from './recovery.js';
import { serializeProject } from './projectfile.js';

// Late-bound callbacks (set by App) to avoid circular imports with io.js
export const hooks = { quickSaveWav: null };

export const app = $state({
  project: newProject(44100),
  rev: 0,
  tool: 'select',
  view: { spp: 128, x0: 0 },
  viewW: 900,
  viewH: 400,
  scrollY: 0,
  sel: { s: 0, e: 0 },
  selTracks: [],
  playing: false,
  paused: false,
  loop: false,
  playPos: 0,
  recording: false,
  recPaused: false,
  recElapsed: 0,
  monitoring: false,
  follow: true,
  dirty: false,
  fileName: '',
  hasHandle: false,
  undoCount: 0,
  redoCount: 0,
  undoLabel: '',
  redoLabel: '',
  historyLabels: [],
  busy: null,
  toasts: [],
  dialog: null,
  spectro: { scale: 'mel', maxFreq: 20000, range: 80 },
  dbWave: false,
  snap: true,
  timeFormat: 'time',
  notes: null,
  notesOpen: false,
  hasProfile: false,
  profileInfo: '',
  screen: 'start', // 'start' | 'editor'
  secure: secureInfo(),
  clipboardLen: 0,
  inputDevices: [],
  deviceId: '',
  recChannels: 1,
  recOpts: { echoCancel: false, noiseSuppress: false, autoGain: false, through: false },
  outputDevices: [],
  outputId: '',
  status: '',
  demoId: '',
  recovery: null,
  selLabel: null,
  hoverTime: null,
  ctxMenu: null,
  editLabel: null,
});

// ------------------------------------------------------------------ helpers
export const rate = () => app.project.sampleRate;
export const touch = () => { app.rev++; };

export function fmtTime(samples, fmt = app.timeFormat, sr = app.project.sampleRate) {
  if (fmt === 'samples') return String(Math.round(samples));
  const sec = samples / sr;
  if (fmt === 'seconds') return sec.toFixed(3) + ' s';
  const neg = sec < 0;
  let a = Math.abs(sec);
  const h = Math.floor(a / 3600); a -= h * 3600;
  const m = Math.floor(a / 60); a -= m * 60;
  const s = Math.floor(a); const ms = Math.round((a - s) * 1000);
  const sFix = ms === 1000 ? s + 1 : s, msFix = ms === 1000 ? 0 : ms;
  const p2 = (n) => String(n).padStart(2, '0');
  return (neg ? '-' : '') + p2(h) + ':' + p2(m) + ':' + p2(sFix) + '.' + String(msFix).padStart(3, '0');
}

export function parseTime(str, fmt = app.timeFormat, sr = app.project.sampleRate) {
  str = String(str).trim();
  if (fmt === 'samples') { const v = parseInt(str, 10); return isFinite(v) ? v : null; }
  if (fmt === 'seconds') { const v = parseFloat(str); return isFinite(v) ? Math.round(v * sr) : null; }
  const parts = str.split(':');
  if (parts.some((p) => p === '' || isNaN(Number(p)))) return null;
  let sec = 0;
  for (const p of parts) sec = sec * 60 + Number(p);
  return Math.round(sec * sr);
}

export function toast(msg, kind = 'info', action = null, ms = 4500) {
  const id = uid('toast');
  app.toasts.push({ id, msg, kind, action });
  if (kind === 'error') console.error('[Penguin Audio]', msg);
  if (ms) setTimeout(() => dismissToast(id), kind === 'error' ? Math.max(ms, 9000) : ms);
  return id;
}
export function dismissToast(id) {
  const i = app.toasts.findIndex((t) => t.id === id);
  if (i >= 0) app.toasts.splice(i, 1);
}

export function setBusy(text, progress = null) {
  app.busy = text ? { text, progress } : null;
}
export function busyProgress(p) {
  if (app.busy) app.busy.progress = p;
}

export function askConfirm(title, message, buttons) {
  return new Promise((resolve) => {
    app.dialog = { type: 'confirm', title, message, buttons, resolve };
  });
}

export function closeDialog() {
  const d = app.dialog;
  app.dialog = null;
  if (d && d.type === 'confirm' && d.resolve) d.resolve(null);
}

// ------------------------------------------------------------------ undo / redo
const undoStack = [];
const redoStack = [];
let lastCoalesce = { key: '', t: 0 };

function snapshot() {
  return {
    project: deepCopy(app.project),
    sel: { ...app.sel },
    selTracks: [...app.selTracks],
  };
}

function syncUndoUi() {
  app.undoCount = undoStack.length;
  app.redoCount = redoStack.length;
  app.undoLabel = undoStack.length ? undoStack[undoStack.length - 1].label : '';
  app.redoLabel = redoStack.length ? redoStack[redoStack.length - 1].label : '';
  app.historyLabels = undoStack.map((u) => u.label);
}

let clipboard = null; // { tracks: [{ clips, nch }], len }

function gcNow() {
  const sets = [collectSourceIds(app.project)];
  for (const u of undoStack) sets.push(collectSourceIds(u.snap.project));
  for (const u of redoStack) sets.push(collectSourceIds(u.snap.project));
  if (clipboard) for (const t of clipboard.tracks) sets.push(new Set(t.clips.map((c) => c.srcId)));
  if (liveRec) sets.push(new Set([liveRec.src.id]));
  gcSources(sets);
}

export function pushUndo(label, snap) {
  undoStack.push({ label, snap });
  if (undoStack.length > 80) undoStack.shift();
  redoStack.length = 0;
  syncUndoUi();
  markDirty();
  gcNow();
}

export function markDirty() {
  app.dirty = true;
  scheduleRecovery();
}

// Run an edit as one undoable step. fn returns false to cancel (nothing recorded).
export function commit(label, fn, opts = {}) {
  if (app.recording) { toast('Stop recording before editing.', 'warn'); return false; }
  const now = performance.now();
  const coalescing = !!opts.coalesce && lastCoalesce.key === opts.coalesce && now - lastCoalesce.t < 900 && undoStack.length > 0;
  const before = coalescing ? null : snapshot();
  let res;
  try {
    res = fn(app.project);
  } catch (e) {
    if (before) app.project = before.project;
    console.error(e);
    toast('Edit failed: ' + (e && e.message ? e.message : e), 'error');
    return false;
  }
  if (res === false) return false;
  if (coalescing) {
    lastCoalesce.t = now;
    markDirty();
  } else {
    pushUndo(label, before);
    lastCoalesce = { key: opts.coalesce || '', t: now };
  }
  touch();
  afterEdit(opts.soft);
  return true;
}

// For interactive drags that mutate the project live: take a snapshot first, push it when done.
export function beginLive() {
  return snapshot();
}
export function endLive(label, snap, changed = true) {
  if (!changed) return;
  pushUndo(label, snap);
  touch();
  afterEdit(false);
}

function afterEdit(soft) {
  clampSelection();
  if (app.playing) {
    if (soft) AE.updateMix(app.project);
    else restartPlayback();
  }
}

export function undo() {
  if (!undoStack.length) return;
  if (app.recording) return;
  const u = undoStack.pop();
  redoStack.push({ label: u.label, snap: snapshot() });
  restoreSnap(u.snap);
  syncUndoUi();
  app.status = 'Undo: ' + u.label;
}
export function redo() {
  if (!redoStack.length) return;
  if (app.recording) return;
  const r = redoStack.pop();
  undoStack.push({ label: r.label, snap: snapshot() });
  restoreSnap(r.snap);
  syncUndoUi();
  app.status = 'Redo: ' + r.label;
}
function restoreSnap(snap) {
  app.project = deepCopy(snap.project);
  app.sel.s = snap.sel.s; app.sel.e = snap.sel.e;
  const ids = new Set(app.project.tracks.map((t) => t.id));
  app.selTracks = snap.selTracks.filter((id) => ids.has(id));
  markDirty();
  touch();
  afterEdit(false);
}
export function undoToIndex(i) {
  // undo everything after history index i (inclusive of i+1..end)
  while (undoStack.length > i + 1) undo();
}

export function resetHistory() {
  undoStack.length = 0;
  redoStack.length = 0;
  lastCoalesce = { key: '', t: 0 };
  syncUndoUi();
}

// ------------------------------------------------------------------ selection / tracks
export function clampSelection() {
  const s = Math.max(0, Math.round(app.sel.s)), e = Math.max(0, Math.round(app.sel.e));
  app.sel.s = Math.min(s, e);
  app.sel.e = Math.max(s, e);
  const ids = new Set(app.project.tracks.map((t) => t.id));
  const f = app.selTracks.filter((id) => ids.has(id));
  if (f.length !== app.selTracks.length) app.selTracks = f;
}

export function setSel(s, e) {
  s = Math.max(0, Math.round(s));
  e = Math.max(0, Math.round(e == null ? s : e));
  app.sel.s = Math.min(s, e);
  app.sel.e = Math.max(s, e);
}

export function hasSel() {
  return app.sel.e > app.sel.s;
}

export function activeTracks() {
  const sel = app.project.tracks.filter((t) => app.selTracks.includes(t.id));
  return sel.length ? sel : app.project.tracks;
}

export function selectTrack(id, additive = false) {
  if (additive) {
    if (app.selTracks.includes(id)) app.selTracks = app.selTracks.filter((x) => x !== id);
    else app.selTracks = [...app.selTracks, id];
  } else app.selTracks = [id];
}

export function selectAll() {
  app.selTracks = app.project.tracks.map((t) => t.id);
  setSel(0, projectLength(app.project));
  touch();
}
export function selectNone() {
  setSel(app.sel.s, app.sel.s);
  touch();
}

export function projectEnd() {
  return projectLength(app.project);
}

function needSel(what) {
  if (!hasSel()) {
    toast('Select a region of audio first (drag in a track) before ' + what + '.', 'warn');
    return false;
  }
  if (!app.project.tracks.length) { toast('There are no tracks yet.', 'warn'); return false; }
  return true;
}

// ------------------------------------------------------------------ edit commands
export function copySel(silent = false) {
  if (!needSel('copying')) return false;
  const { s, e } = app.sel;
  const tracks = activeTracks().map((t) => ({ clips: copyRange(t, s, e), nch: trackChannels(t) }));
  clipboard = { tracks, len: e - s };
  app.clipboardLen = e - s;
  if (!silent) app.status = 'Copied ' + ((e - s) / rate()).toFixed(2) + ' s';
  return true;
}

export function cutSel(ripple = true) {
  if (!needSel('cutting')) return;
  if (!copySel(true)) return;
  deleteSel(ripple, 'Cut');
}

export function deleteSel(ripple = true, label = 'Delete') {
  if (!needSel('deleting')) return;
  const { s, e } = app.sel;
  const tracks = activeTracks();
  commit(ripple ? label : 'Split ' + label.toLowerCase(), (p) => {
    for (const t of tracks) deleteRange(t, s, e, ripple);
    if (ripple) shiftLabels(p, s, -(e - s));
  });
  setSel(s, s);
}

export function silenceSel() {
  if (!needSel('silencing')) return;
  const { s, e } = app.sel;
  const tracks = activeTracks();
  commit('Silence', () => { for (const t of tracks) deleteRange(t, s, e, false); });
}

export function trimSel() {
  if (!needSel('trimming')) return;
  const { s, e } = app.sel;
  const tracks = activeTracks();
  commit('Trim to selection', () => { for (const t of tracks) trimTrack(t, s, e); });
}

export function splitAtSel() {
  if (!app.project.tracks.length) return;
  const { s, e } = app.sel;
  const tracks = activeTracks();
  commit('Split', () => {
    let did = false;
    for (const t of tracks) {
      const before = t.clips.length;
      splitTrackAt(t, s);
      if (e > s) splitTrackAt(t, e);
      if (t.clips.length !== before) did = true;
    }
    if (!did) { toast('Nothing to split here — place the cursor inside a clip.', 'warn'); return false; }
  });
}

export function duplicateSel() {
  if (!needSel('duplicating')) return;
  const { s, e } = app.sel;
  const tracks = activeTracks();
  commit('Duplicate to new track', (p) => {
    const ids = [];
    for (const t of tracks) {
      const nt = newTrack(t.name + ' copy', t.color + 1, { gain: t.gain, pan: t.pan, view: t.view, height: t.height });
      for (const c of copyRange(t, s, e)) { c.start += s; nt.clips.push(c); }
      p.tracks.splice(p.tracks.indexOf(t) + 1, 0, nt);
      ids.push(nt.id);
    }
    app.selTracks = ids;
  });
}

export function joinClips() {
  const tracks = activeTracks();
  const { s, e } = app.sel;
  commit('Join clips', () => {
    let did = false;
    for (const t of tracks) {
      const inRange = t.clips.filter((c) => (hasSel() ? clipEnd(c) > s && c.start < e : true));
      if (inRange.length < 2) continue;
      const a = Math.min(...inRange.map((c) => c.start)), b = Math.max(...inRange.map(clipEnd));
      const nch = trackChannels({ clips: inRange });
      const pcm = renderRange({ clips: inRange }, a, b, nch);
      const src = addSource(pcm);
      t.clips = t.clips.filter((c) => !inRange.includes(c));
      t.clips.push(newClip(src.id, a, 0, b - a, { name: inRange[0].name }));
      sortClips(t);
      did = true;
    }
    if (!did) { toast('Select a region that covers two or more clips on a track to join them.', 'warn'); return false; }
  });
}

export function paste(overwrite = false) {
  if (!clipboard || !clipboard.tracks.length) { toast('The clipboard is empty — copy or cut something first.', 'warn'); return; }
  const pos = app.sel.s;
  const hadSel = hasSel();
  const { s, e } = app.sel;
  commit(overwrite ? 'Paste over' : 'Paste', (p) => {
    let targets = p.tracks.filter((t) => app.selTracks.includes(t.id));
    if (!targets.length) targets = p.tracks.length ? [p.tracks[0]] : [];
    const clipTracks = clipboard.tracks;
    const assign = [];
    if (clipTracks.length === 1) for (const t of targets) assign.push([t, clipTracks[0]]);
    else {
      clipTracks.forEach((ct, i) => {
        let t = targets[i];
        if (!t) {
          t = newTrack('Pasted ' + (i + 1), p.tracks.length);
          p.tracks.push(t);
        }
        assign.push([t, ct]);
      });
    }
    if (!assign.length) {
      const t = newTrack('Pasted', p.tracks.length);
      p.tracks.push(t);
      assign.push([t, clipTracks[0]]);
    }
    for (const [t, ct] of assign) {
      if (hadSel) deleteRange(t, s, e, !overwrite);
      insertClips(t, pos, ct.clips, clipboard.len, !overwrite);
    }
    if (!overwrite) shiftLabels(p, pos, clipboard.len);
    app.selTracks = assign.map(([t]) => t.id);
  });
  setSel(pos, pos + clipboard.len);
}

export function selectedClipRange(timePos) {
  // clip under time position on selected tracks
  for (const t of activeTracks()) for (const c of t.clips) if (timePos >= c.start && timePos < clipEnd(c)) return [c.start, clipEnd(c)];
  return null;
}

// ------------------------------------------------------------------ tracks
export function addEmptyTrack() {
  commit('Add track', (p) => {
    const t = newTrack('Track ' + (p.tracks.length + 1), p.tracks.length);
    p.tracks.push(t);
    app.selTracks = [t.id];
  });
}

export function removeTracks(ids) {
  if (!ids.length) return;
  commit('Remove track', (p) => {
    p.tracks = p.tracks.filter((t) => !ids.includes(t.id));
  });
}

export function moveTrack(id, dir) {
  commit('Move track', (p) => {
    const i = p.tracks.findIndex((t) => t.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= p.tracks.length) return false;
    const [t] = p.tracks.splice(i, 1);
    p.tracks.splice(j, 0, t);
  });
}

export function setTrackProp(id, key, value, label, coalesce = false) {
  const soft = ['gain', 'pan', 'mute', 'solo'].includes(key);
  commit(label || 'Change track ' + key, (p) => {
    const t = p.tracks.find((x) => x.id === id);
    if (!t) return false;
    t[key] = value;
  }, { soft, coalesce: coalesce ? 'tp:' + id + key : '' });
}

export function trackToMono(ids) {
  commit('Stereo track to mono', (p) => {
    let did = false;
    for (const t of p.tracks) {
      if (!ids.includes(t.id)) continue;
      if (trackChannels(t) < 2) continue;
      const len = projectLength({ tracks: [t] });
      const pcm = renderRange(t, 0, len, 2);
      const m = new Float32Array(len);
      for (let i = 0; i < len; i++) m[i] = (pcm[0][i] + pcm[1][i]) * 0.5;
      const src = addSource([m]);
      t.clips = [newClip(src.id, 0, 0, len, { name: t.name })];
      did = true;
    }
    if (!did) { toast('Selected tracks are already mono.', 'warn'); return false; }
  });
}

export async function mixSelectedToNewTrack() {
  const p = app.project;
  const tracks = activeTracks();
  if (!tracks.length) return;
  const len = projectLength({ tracks });
  if (len === 0) { toast('Nothing to mix.', 'warn'); return; }
  setBusy('Mixing tracks…');
  try {
    const sub = { sampleRate: p.sampleRate, tracks: deepCopy(tracks).map((t) => ({ ...t, mute: false, solo: false })), labels: [] };
    const out = await AE.renderMix(sub, 0, len, { channels: 2 });
    commit('Mix and render', (proj) => {
      const src = addSource(out);
      const nt = newTrack('Mix', proj.tracks.length);
      nt.clips.push(newClip(src.id, 0, 0, len, { name: 'Mix' }));
      proj.tracks.push(nt);
      app.selTracks = [nt.id];
    });
  } catch (e) {
    toast('Mix failed: ' + e.message, 'error');
  } finally { setBusy(null); }
}

// ------------------------------------------------------------------ labels
export function addLabel(text = '', at = null) {
  const s = at ? at.s : app.sel.s, e = at ? at.e : app.sel.e;
  let id = '';
  commit('Add label', (p) => {
    const l = { id: uid('l'), start: s, end: e, text };
    p.labels.push(l);
    id = l.id;
  });
  return id;
}
export function updateLabel(id, patch, label = 'Edit label', coalesce = '') {
  commit(label, (p) => {
    const l = p.labels.find((x) => x.id === id);
    if (!l) return false;
    Object.assign(l, patch);
    if (l.end < l.start) { const t = l.end; l.end = l.start; l.start = t; }
  }, { coalesce });
}
export function splitAtLabels() {
  const pts = new Set();
  for (const l of app.project.labels) { pts.add(l.start); if (l.end > l.start) pts.add(l.end); }
  const tracks = activeTracks();
  commit('Split at labels', () => {
    let n = 0;
    for (const t of tracks) for (const p of pts) { const b = t.clips.length; splitTrackAt(t, p); n += t.clips.length - b; }
    if (!n) { toast('No clip crosses a label boundary on the selected tracks.', 'warn'); return false; }
  });
}
export function removeLabel(id) {
  commit('Delete label', (p) => { p.labels = p.labels.filter((l) => l.id !== id); });
}

// ------------------------------------------------------------------ view
export function pxToSample(px) { return app.view.x0 + px * app.view.spp; }
export function sampleToPx(s) { return (s - app.view.x0) / app.view.spp; }

export const MIN_SPP = 0.02;
export function clampView() {
  const v = app.view;
  v.spp = Math.max(MIN_SPP, Math.min(v.spp, 4e6));
  const total = Math.max(projectEnd() + app.viewW * v.spp * 0.5, 0);
  v.x0 = Math.max(-v.spp * 20, Math.min(v.x0, Math.max(0, total - app.viewW * v.spp * 0.2)));
  if (v.x0 < 0 && v.x0 > -v.spp * 20) v.x0 = Math.max(v.x0, -v.spp * 20);
}

export function zoomAt(factor, anchorSample = null) {
  const v = app.view;
  const a = anchorSample ?? (app.playing ? app.playPos : hasSel() ? (app.sel.s + app.sel.e) / 2 : app.sel.s);
  const ax = (a - v.x0) / v.spp;
  const px = ax >= 0 && ax <= app.viewW ? ax : app.viewW / 2;
  v.spp = Math.max(MIN_SPP, Math.min(4e6, v.spp * factor));
  v.x0 = a - px * v.spp;
  clampView();
  touch();
}
export function zoomToRange(s, e, pad = 0.04) {
  const len = Math.max(16, e - s);
  const w = Math.max(100, app.viewW);
  app.view.spp = Math.max(MIN_SPP, (len * (1 + pad * 2)) / w);
  app.view.x0 = s - len * pad;
  clampView();
  touch();
}
export function zoomFit() {
  const len = projectEnd();
  if (len <= 0) { app.view.spp = rate() / 100; app.view.x0 = 0; touch(); return; }
  zoomToRange(0, len, 0.02);
  app.view.x0 = Math.max(0, app.view.x0);
}
export function zoomSelection() {
  if (hasSel()) zoomToRange(app.sel.s, app.sel.e);
  else toast('Make a selection first to zoom to it.', 'warn');
}
export function zoomSample() {
  zoomAt(1 / 8 / app.view.spp * 1, app.sel.s);
  app.view.spp = 1 / 8;
  touch();
}
export function scrollToSample(s, centre = false) {
  const v = app.view;
  if (centre) v.x0 = s - (app.viewW * v.spp) / 2;
  else if (s < v.x0 || s > v.x0 + app.viewW * v.spp) v.x0 = s - app.viewW * v.spp * 0.1;
  clampView();
  touch();
}

// ------------------------------------------------------------------ transport
let rafId = 0;
let playStart = 0;

function playRegion(loop) {
  const len = projectEnd();
  if (hasSel()) return [app.sel.s, app.sel.e];
  let from = app.sel.s;
  if (from >= len) from = 0;
  return [from, len];
}

export function startPlayback(loop = app.loop) {
  if (app.recording) return;
  if (!projectEnd()) { toast('Nothing to play yet — record, import audio or open a demo.', 'warn'); return; }
  const [from, to] = playRegion(loop);
  if (to <= from) return;
  try {
    AE.play(app.project, from, to, loop);
  } catch (e) {
    toast('Could not start playback: ' + e.message, 'error');
    return;
  }
  playStart = from;
  app.playing = true;
  app.paused = false;
  app.playPos = from;
  AE.engine.onEnded = (pos, ended) => {
    app.playing = false;
    app.paused = false;
    if (!hasSel()) setSel(ended ? playStart : Math.round(pos), ended ? playStart : Math.round(pos));
    app.playPos = Math.round(pos);
    touch();
  };
  cancelAnimationFrame(rafId);
  tick();
}

function restartPlayback() {
  if (!app.playing) return;
  const pos = Math.round(AE.getPosition() ?? app.playPos);
  const loop = AE.engine.session ? AE.engine.session.loop : false;
  const keepSel = hasSel();
  const [from, to] = keepSel ? [Math.max(pos, app.sel.s), app.sel.e] : [pos, projectEnd()];
  if (to <= from) { stopPlayback(); return; }
  try { AE.play(app.project, from, to, loop && keepSel); } catch { /* ignore */ }
}

function tick() {
  if (!app.playing) return;
  const pos = AE.getPosition();
  if (pos != null) {
    app.playPos = Math.round(pos);
    if (app.follow && !app.paused) {
      const v = app.view;
      const right = v.x0 + app.viewW * v.spp;
      if (pos > right - app.viewW * v.spp * 0.04 || pos < v.x0) {
        v.x0 = Math.max(0, pos - app.viewW * v.spp * 0.08);
        touch();
      }
    }
  }
  rafId = requestAnimationFrame(tick);
}

export function stopPlayback() {
  AE.stopPreview();
  if (app.playing) AE.stop(false, false);
  app.playing = false;
  app.paused = false;
}

export function togglePlay(loop = false) {
  if (app.recording) { stopRecording(); return; }
  if (app.playing) { stopPlayback(); return; }
  AE.stopPreview();
  startPlayback(loop || app.loop);
}
export function togglePause() {
  if (app.recording) { pauseRecording(!app.recPaused); return; }
  if (!app.playing) return;
  if (app.paused) { AE.resume(); app.paused = false; } else { AE.pause(); app.paused = true; }
}
export function toggleLoop() {
  app.loop = !app.loop;
  if (app.playing) restartPlayback();
}

export function cursorTo(s, extend = false) {
  s = Math.max(0, Math.round(s));
  if (extend) {
    const anchor = app.sel.s === app.sel.e ? app.sel.s : app.sel.s;
    setSel(anchor, s);
  } else setSel(s, s);
  scrollToSample(s);
  touch();
}

// ------------------------------------------------------------------ recording
let liveRec = null;

export function inputDevicesChanged(list) { app.inputDevices = list; }

let recStarting = false;
export async function startRecording(append = false) {
  const R = RecMod;
  if (app.recording || recStarting) return;
  recStarting = true;
  try {
    await startRecordingInner(append);
  } finally { recStarting = false; }
}

async function startRecordingInner(append) {
  const R = RecMod;
  stopPlayback();
  try {
    if (!R.isMonitoring()) {
      await R.startMonitor({ deviceId: app.deviceId, channels: app.recChannels, ...app.recOpts });
      app.monitoring = true;
    }
    R.setMonitorThrough(app.recOpts.through);
  } catch (e) {
    handleMicError(e);
    return;
  }
  try { app.inputDevices = await R.listInputs(); } catch { /* ignore */ }
  const p = app.project;
  const nch = R.rec.nch;
  const cap = Math.max(65536, p.sampleRate * 30);
  const ch = [];
  for (let k = 0; k < nch; k++) ch.push(new Float32Array(cap));
  const src = new Source(ch, 0);
  src.live = true;
  registerSource(src);
  const before = snapshot();
  const startAt = app.sel.s;
  let track = null;
  if (append) {
    track = p.tracks.find((t) => app.selTracks.includes(t.id));
  }
  const clipStart = append && track ? Math.max(startAt, projectLength({ tracks: [track] })) : startAt;
  const clip = newClip(src.id, clipStart, 0, 0, { name: 'Recording' });
  if (!track) {
    track = newTrack('Recording ' + (p.tracks.length + 1), p.tracks.length);
    p.tracks.push(track);
  }
  track.clips.push(clip);
  const tid = track.id;
  const cid = clip.id;
  app.selTracks = [tid];
  const ratio = p.sampleRate / R.rec.rate;
  let frac = 0, last = new Array(nch).fill(0);
  liveRec = { src, tid, cid, before, startAt: clipStart, t0: performance.now(), ratio };
  R.beginRecording((chunks) => {
    // optional cheap resample to project rate for live display; final pass is high-quality
    let outs = chunks;
    if (Math.abs(ratio - 1) > 1e-6) {
      outs = [];
      const n = chunks[0].length;
      for (let k = 0; k < nch; k++) {
        const inp = chunks[Math.min(k, chunks.length - 1)];
        const arr = [];
        let pos = frac;
        while (pos < n) {
          const i0 = Math.floor(pos), f = pos - i0;
          const a = i0 < 0 ? last[k] : inp[i0], b = i0 + 1 < n ? inp[i0 + 1] : inp[n - 1];
          arr.push(a + (b - a) * f);
          pos += 1 / ratio;
        }
        if (k === nch - 1) frac = pos - n;
        last[k] = inp[n - 1];
        outs.push(Float32Array.from(arr));
      }
    }
    const add = outs[0].length;
    if (src.length + add > src.ch[0].length) {
      const ncap = Math.max(src.ch[0].length * 2, src.length + add);
      src.ch = src.ch.map((c) => { const n = new Float32Array(ncap); n.set(c.subarray(0, src.length)); return n; });
    }
    for (let k = 0; k < nch; k++) src.ch[k].set(outs[Math.min(k, outs.length - 1)], src.length);
    src.length += add;
    const t = app.project.tracks.find((x) => x.id === tid);
    const c = t && t.clips.find((x) => x.id === cid);
    if (c) c.len = src.length;
    app.recElapsed = src.length / p.sampleRate;
    const v = app.view;
    const end = clipStart + src.length;
    if (end > v.x0 + app.viewW * v.spp * 0.92) v.x0 = Math.max(0, end - app.viewW * v.spp * 0.6);
    app.playPos = end;
    touch();
  });
  app.recording = true;
  app.recPaused = false;
  app.recElapsed = 0;
  app.status = 'Recording…';
}

export function pauseRecording(p) {
  RecMod.pauseRecording(p);
  app.recPaused = p;
}

export async function stopRecording() {
  if (!app.recording || !liveRec) return;
  const R = RecMod;
  const lr = liveRec;
  const { chans, rate: srcRate } = R.endRecording();
  app.recording = false;
  app.recPaused = false;
  if (!app.recOpts.keepMonitor) { R.stopMonitor(); app.monitoring = false; }
  let finalCh = chans;
  const sr = app.project.sampleRate;
  try {
    if (srcRate !== sr && chans[0].length > 0) finalCh = await resampleChans(chans, srcRate, sr);
  } catch (e) {
    console.warn('high-quality resample failed, keeping live data', e);
    finalCh = null;
  }
  const t = app.project.tracks.find((x) => x.id === lr.tid);
  const c = t && t.clips.find((x) => x.id === lr.cid);
  liveRec = null;
  if (!c || (finalCh ? finalCh[0].length : lr.src.length) === 0) {
    if (t) { t.clips = t.clips.filter((x) => x.id !== lr.cid); if (!t.clips.length) app.project.tracks = app.project.tracks.filter((x) => x !== t); }
    lr.src.live = false;
    toast('Recording was empty — nothing was captured. Check the input device and level meter.', 'warn');
    touch();
    return;
  }
  if (finalCh) {
    lr.src.ch = finalCh;
    lr.src.length = finalCh[0].length;
  } else {
    lr.src.ch = lr.src.ch.map((x) => x.slice(0, lr.src.length));
  }
  lr.src.live = false;
  lr.src.pyr = null;
  lr.src.rev++;
  c.len = lr.src.length;
  pushUndo('Record', lr.before);
  setSel(lr.startAt, lr.startAt + c.len);
  touch();
  const secs = (c.len / sr).toFixed(1);
  app.status = 'Recorded ' + secs + ' s';
  toast('Recorded ' + secs + ' s.', 'ok', { label: 'Save WAV…', run: () => hooks.quickSaveWav && hooks.quickSaveWav([lr.tid]) }, 12000);
}

async function resampleChans(chans, from, to) {
  const n = chans[0].length;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const outLen = Math.max(1, Math.round((n * to) / from));
  const ctx = new OAC(chans.length, outLen, to);
  const buf = ctx.createBuffer(chans.length, n, from);
  chans.forEach((c, k) => buf.copyToChannel(c, k));
  const bs = ctx.createBufferSource();
  bs.buffer = buf;
  bs.connect(ctx.destination);
  bs.start();
  const out = await ctx.startRendering();
  return chans.map((_, k) => out.getChannelData(k).slice());
}
export { resampleChans };

export function handleMicError(e) {
  const code = e && (e.code || e.name);
  let msg;
  if (code === 'INSECURE') msg = e.message;
  else if (code === 'NotAllowedError' || code === 'PermissionDeniedError') msg = 'Microphone permission was denied. Allow microphone access in the browser (address-bar lock icon) and try again.';
  else if (code === 'NotFoundError' || code === 'DevicesNotFoundError') msg = 'No microphone was found. Plug one in or choose another input device.';
  else if (code === 'NotReadableError') msg = 'The microphone is in use by another application or cannot be opened.';
  else msg = 'Could not start recording: ' + (e && e.message ? e.message : e);
  app.dialog = { type: 'micError', message: msg, insecure: code === 'INSECURE' };
  console.error('[Penguin Audio] mic error', e);
}

export async function toggleMonitor() {
  const R = RecMod;
  if (app.recording || recStarting) return;
  recStarting = true;
  try { await toggleMonitorInner(); } finally { recStarting = false; }
}
async function toggleMonitorInner() {
  const R = RecMod;
  if (R.isMonitoring()) { R.stopMonitor(); app.monitoring = false; return; }
  try {
    await R.startMonitor({ deviceId: app.deviceId, channels: app.recChannels, ...app.recOpts });
    R.setMonitorThrough(app.recOpts.through);
    app.monitoring = true;
    app.inputDevices = await R.listInputs();
    if (!app.deviceId && R.rec.deviceId) app.deviceId = R.rec.deviceId;
  } catch (e) { handleMicError(e); }
}

export async function refreshDevices() {
  const R = RecMod;
  try {
    app.inputDevices = await R.listInputs();
    app.outputDevices = await R.listOutputs();
  } catch { /* ignore */ }
}

export async function changeInputDevice(id) {
  app.deviceId = id;
  const R = RecMod;
  if (R.isMonitoring() && !app.recording) {
    R.stopMonitor(); app.monitoring = false;
    await toggleMonitor();
  }
}

// ------------------------------------------------------------------ effects
export function effectRange(scope = 'auto') {
  const len = projectEnd();
  if (scope !== 'all' && hasSel()) return [app.sel.s, app.sel.e];
  return [0, len];
}

export function applyOutputToTrack(track, s, e, out, mode) {
  const newLen = out[0].length;
  const src = addSource(out);
  if (mode === 'change') {
    deleteRange(track, s, e, true);
    insertClips(track, s, [newClip(src.id, 0, 0, newLen)], newLen, true);
  } else {
    const selLen = e - s;
    deleteRange(track, s, e, false);
    const mainLen = Math.min(newLen, selLen);
    track.clips.push(newClip(src.id, s, 0, mainLen));
    if (newLen > selLen) track.clips.push(newClip(src.id, e, selLen, newLen - selLen));
    sortClips(track);
  }
}

export async function processTracks(effectId, params, range, tracks, onProgress, maxLen = Infinity) {
  const def = EFFECTS[effectId];
  const [s, e0] = range;
  const e = Math.min(e0, s + maxLen);
  const results = [];
  let i = 0;
  for (const t of tracks) {
    const has = t.clips.some((c) => clipEnd(c) > s && c.start < e);
    if (!has) { i++; continue; }
    const nch = trackChannels(t);
    const chans = renderRange(t, s, e, nch);
    const out = await runEffectAsync(effectId, chans, rate(), params, (p) => onProgress && onProgress((i + p) / tracks.length));
    results.push({ trackId: t.id, out, chans });
    i++;
  }
  void def;
  return results;
}

export async function applyEffect(effectId, params, scope = 'auto') {
  const def = EFFECTS[effectId];
  if (!def) return;
  if (!app.project.tracks.length) { toast('Add or import some audio first.', 'warn'); return; }
  const range = effectRange(scope);
  if (range[1] <= range[0]) { toast('There is no audio to process.', 'warn'); return; }
  const tracks = activeTracks();
  stopPlayback();
  setBusy('Applying ' + def.name + '…', 0);
  try {
    const results = await processTracks(effectId, params, range, tracks, busyProgress);
    if (!results.length) { toast('The selected tracks have no audio in that range.', 'warn'); return; }
    const [s, e] = range;
    commit(def.name, (p) => {
      let delta = 0;
      for (const r of results) {
        const t = p.tracks.find((x) => x.id === r.trackId);
        if (!t) continue;
        applyOutputToTrack(t, s, e, r.out, def.lengthMode === 'change' ? 'change' : 'same');
        delta = r.out[0].length - (e - s);
      }
      if (def.lengthMode === 'change' && delta !== 0) {
        if (delta < 0) shiftLabels(p, s + (e - s) + delta, delta);
        else shiftLabels(p, e, delta);
      }
      if (def.lengthMode === 'change') {
        const nl = results[0].out[0].length;
        app.sel.s = s; app.sel.e = s + nl;
      }
    });
    app.status = def.name + ' applied';
  } catch (err) {
    toast(def.name + ' failed: ' + err.message, 'error');
  } finally {
    setBusy(null);
  }
}

// ------------------------------------------------------------------ generate
export function generate(kind, p) {
  const sr = rate();
  const len = Math.max(1, Math.round(p.duration * sr));
  const at = app.sel.s;
  if (kind === 'silence') {
    commit('Generate silence', (proj) => {
      const targets = proj.tracks.filter((t) => app.selTracks.includes(t.id));
      if (!targets.length) { toast('Select a track to insert silence into.', 'warn'); return false; }
      for (const t of targets) insertClips(t, at, [], len, true);
      shiftLabels(proj, at, len);
    });
    return;
  }
  const out = new Float32Array(len);
  const amp = Math.pow(10, p.ampDb / 20);
  if (kind === 'tone') {
    const w = (2 * Math.PI * p.freq) / sr;
    for (let i = 0; i < len; i++) {
      const ph = w * i;
      let v;
      switch (p.wave) {
        case 'square': v = Math.sin(ph) >= 0 ? 1 : -1; break;
        case 'saw': v = 2 * ((p.freq * i / sr) % 1) - 1; break;
        case 'triangle': v = 2 * Math.abs(2 * ((p.freq * i / sr) % 1) - 1) - 1; break;
        default: v = Math.sin(ph);
      }
      out[i] = v * amp;
    }
    const f = Math.min(len >> 1, Math.round(sr * 0.004));
    for (let i = 0; i < f; i++) { out[i] *= i / f; out[len - 1 - i] *= i / f; }
  } else if (kind === 'noise') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const wn = Math.random() * 2 - 1;
      let v;
      if (p.color === 'pink') {
        b0 = 0.99886 * b0 + wn * 0.0555179; b1 = 0.99332 * b1 + wn * 0.0750759; b2 = 0.969 * b2 + wn * 0.153852;
        b3 = 0.8665 * b3 + wn * 0.3104856; b4 = 0.55 * b4 + wn * 0.5329522; b5 = -0.7616 * b5 - wn * 0.016898;
        v = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + wn * 0.5362) * 0.11; b6 = wn * 0.115926;
      } else if (p.color === 'brown') {
        last = (last + 0.02 * wn) / 1.02; v = last * 3.5;
      } else v = wn;
      out[i] = v * amp;
    }
  }
  commit('Generate ' + kind, (proj) => {
    const src = addSource([out]);
    const nt = newTrack(kind === 'tone' ? 'Tone ' + p.freq + ' Hz' : 'Noise', proj.tracks.length);
    nt.clips.push(newClip(src.id, at, 0, len, { name: nt.name }));
    proj.tracks.push(nt);
    app.selTracks = [nt.id];
  });
  setSel(at, at + len);
}

// ------------------------------------------------------------------ recovery autosave (IndexedDB)
let recTimer = 0;
function scheduleRecovery() {
  clearTimeout(recTimer);
  recTimer = setTimeout(async () => {
    try {
      if (app.recording || !app.project.tracks.length) return;
      const rec = RecoveryMod;
      await rec.saveRecovery(serializeProject(app.project), app.project.name);
    } catch (e) { console.warn('autosave skipped', e); }
  }, 4000);
}

export function loadingProject(project, name, selTrack = null) {
  stopPlayback();
  app.project = project;
  app.project.name = name || project.name || 'Untitled';
  resetHistory();
  app.sel.s = app.sel.e = 0;
  app.selTracks = selTrack ? [selTrack] : project.tracks.length ? [project.tracks[0].id] : [];
  app.dirty = false;
  app.hasProfile = app.hasProfile; // keep noise profile across projects
  AE.clearBufferCache();
  gcNow();
  app.screen = 'editor';
  app.view.x0 = 0;
  zoomFit();
  touch();
}

export { newProject, newTrack, newClip, cloneClip, addSource, SRC };

// ------------------------------------------------------------------ noise profile
export const noise = { profile: null };

export async function captureNoiseProfile() {
  if (!hasSel()) { toast('Select a stretch of pure noise (room tone, no speech) first, then capture the profile.', 'warn'); return false; }
  const { s, e } = app.sel;
  if (e - s < rate() * 0.05) { toast('That selection is too short for a noise profile — pick at least 0.1 s.', 'warn'); return false; }
  const t = activeTracks()[0];
  if (!t) return false;
  const chans = renderRange(t, s, e, trackChannels(t));
  try {
    noise.profile = await noiseProfileAsync(chans, rate());
    app.hasProfile = true;
    app.profileInfo = ((e - s) / rate()).toFixed(2) + ' s from “' + t.name + '” at ' + fmtTime(s);
    return true;
  } catch (err) {
    toast('Could not analyse the noise: ' + err.message, 'error');
    return false;
  }
}

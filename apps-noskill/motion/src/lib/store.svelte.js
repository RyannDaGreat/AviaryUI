import {
  createProject, createTrack, createClip, createEffect, clipEnd, projectEnd, setKeyframe, removeKeyframeAt,
  kfIndexAt, baseValue, setBaseValue, paramAt, isAnimated, CLIP_COLORS, PARAMS, parseKey, paramBounds,
} from './project.js';
import { uid, clamp, deepClone } from './util.js';
import { BEZIER_PRESETS, ease } from './easing.js';
import { MUSIC_BY_ID } from './gen/music.js';
import { SCENES } from './gen/scenes.js';
import { defaultTitle, TITLE_PRESETS } from './titles.js';
import { LOOKS } from './effects.js';
import { ensureSynthStore } from './media.js';

export const S = $state({
  project: createProject(),
  rev: 0,
  time: 0,
  playing: false,
  loop: false,
  zoom: 90,
  selection: [],
  tool: 'select',
  snap: true,
  leftTab: 'media',
  rightTab: 'clip',
  bottomTab: 'timeline',
  graphKey: null,
  graphSel: -1,
  toasts: [],
  dialog: null,
  startScreen: true,
  dirty: false,
  fileName: null,
  fileHandle: null,
  canUndo: false,
  canRedo: false,
  previewScale: 1,
  showSafe: false,
  showScopes: false,
  showEnv: true,
  menu: null,
  busy: null,
  meter: 0,
  demoId: null,
  snapLine: null,
  ctxMenu: null,
});

export const env = {
  secure: typeof window !== 'undefined' ? window.isSecureContext : true,
  fsa: typeof window !== 'undefined' && 'showSaveFilePicker' in window && window.isSecureContext,
  webcodecs: typeof window !== 'undefined' && typeof window.VideoEncoder !== 'undefined' && typeof window.VideoFrame !== 'undefined',
  camera: typeof navigator !== 'undefined' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
  mediaRecorder: typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined',
};

// ---------- toasts ----------
export function toast(msg, kind = 'info', ms = 4200) {
  const id = uid('t');
  S.toasts.push({ id, msg, kind });
  setTimeout(() => {
    const i = S.toasts.findIndex((t) => t.id === id);
    if (i >= 0) S.toasts.splice(i, 1);
  }, ms);
}

// ---------- history ----------
let undoStack = [];
let redoStack = [];
let lastKey = null;
let lastAt = 0;
let pending = null;

function syncHist() {
  S.canUndo = undoStack.length > 0;
  S.canRedo = redoStack.length > 0;
}
const ser = () => JSON.stringify(S.project);

function pushUndo(label, before) {
  undoStack.push({ s: before, label });
  if (undoStack.length > 120) undoStack.shift();
  redoStack = [];
  syncHist();
}

export function edit(label, fn, opts = {}) {
  const before = ser();
  fn(S.project);
  const after = ser();
  if (before === after) return false;
  const now = performance.now();
  if (opts.coalesce && lastKey === opts.coalesce && now - lastAt < 900 && undoStack.length) {
    redoStack = [];
    syncHist();
  } else pushUndo(label, before);
  lastKey = opts.coalesce || null;
  lastAt = now;
  S.rev++;
  S.dirty = true;
  return true;
}

export function begin(label) {
  if (pending) end();
  pending = { label, before: ser() };
}
export function touch() {
  S.rev++;
}
export function end() {
  if (!pending) return;
  const after = ser();
  if (after !== pending.before) {
    pushUndo(pending.label, pending.before);
    lastKey = null;
    S.dirty = true;
  }
  pending = null;
  S.rev++;
}

export function undo() {
  if (pending) end();
  const e = undoStack.pop();
  if (!e) return;
  redoStack.push({ s: ser(), label: e.label });
  S.project = JSON.parse(e.s);
  afterRestore();
  toast('Undo: ' + e.label, 'info', 1400);
}
export function redo() {
  const e = redoStack.pop();
  if (!e) return;
  undoStack.push({ s: ser(), label: e.label });
  S.project = JSON.parse(e.s);
  afterRestore();
  toast('Redo: ' + e.label, 'info', 1400);
}
function afterRestore() {
  const ids = new Set(S.project.clips.map((c) => c.id));
  S.selection = S.selection.filter((i) => ids.has(i));
  S.rev++;
  S.dirty = true;
  lastKey = null;
  syncHist();
}
export function resetHistory() {
  undoStack = [];
  redoStack = [];
  pending = null;
  lastKey = null;
  syncHist();
}

// ---------- selection helpers ----------
export const clipById = (id) => S.project.clips.find((c) => c.id === id);
export const trackById = (id) => S.project.tracks.find((t) => t.id === id);
export const selClip = () => (S.selection.length ? clipById(S.selection[S.selection.length - 1]) : null);
export function select(ids, additive = false) {
  if (additive) {
    const s = new Set(S.selection);
    for (const i of ids) (s.has(i) ? s.delete(i) : s.add(i));
    S.selection = [...s];
  } else S.selection = [...ids];
}
export const fps = () => S.project.fps;
export const snapFrame = (t) => Math.round(t * S.project.fps) / S.project.fps;
export const endTime = () => Math.max(projectEnd(S.project), 1 / S.project.fps);

// ---------- media ----------
export function addMediaEntry(entry) {
  edit('Import media', (p) => { p.media.push(entry); });
  return entry;
}

export function ensureSynthMedia(project, synthId) {
  let m = project.media.find((x) => x.synth === synthId);
  if (!m) {
    const info = MUSIC_BY_ID[synthId];
    m = { id: uid('med'), name: info.name, kind: 'audio', synth: synthId, dur: info.duration, w: 0, h: 0, hasAudio: true, size: 0, embedded: false };
    project.media.push(m);
  }
  ensureSynthStore(m);
  return m;
}

// ---------- tracks & placement ----------
const VISUAL = new Set(['video', 'image', 'gen', 'title', 'solid', 'adjust']);
export const trackTypeFor = (clipType) => (VISUAL.has(clipType) ? 'video' : 'audio');

function trackFree(project, trackId, start, dur) {
  return !project.clips.some((c) => c.track === trackId && c.start < start + dur - 1e-4 && clipEnd(c) > start + 1e-4);
}

export function nextTrackName(project, type) {
  const n = project.tracks.filter((t) => t.type === type).length + 1;
  return (type === 'video' ? 'V' : 'A') + n;
}

export function addTrack(type, atTop = true) {
  edit('Add track', (p) => {
    const t = createTrack(type, nextTrackName(p, type));
    if (type === 'video') {
      // new video track goes above the topmost video track
      p.tracks.unshift(t);
    } else p.tracks.push(t);
  });
}

export function findTrackFor(project, type, start, dur, preferred) {
  const ttype = trackTypeFor(type);
  if (preferred) {
    const t = project.tracks.find((x) => x.id === preferred && x.type === ttype && !x.lock);
    if (t) return t.id;
  }
  const cands = project.tracks.filter((t) => t.type === ttype && !t.lock);
  const ordered = ttype === 'video' ? [...cands].reverse() : cands;
  for (const t of ordered) if (trackFree(project, t.id, start, dur)) return t.id;
  const nt = createTrack(ttype, nextTrackName(project, ttype));
  if (ttype === 'video') project.tracks.unshift(nt);
  else project.tracks.push(nt);
  return nt.id;
}

export function placeClip(project, clip, preferredTrack) {
  clip.track = findTrackFor(project, clip.type, clip.start, clip.dur, preferredTrack);
  project.clips.push(clip);
  return clip;
}

export function addClipFromMedia(mediaId, start, trackId) {
  const m = S.project.media.find((x) => x.id === mediaId);
  if (!m) return null;
  start = start ?? S.time;
  const type = m.kind;
  const dur = m.kind === 'image' ? 5 : Math.max(0.2, m.dur || 5);
  let clip;
  edit('Add ' + m.name, (p) => {
    clip = createClip(type, null, start, dur, { media: mediaId, name: m.name, mediaDur: m.dur });
    if (type === 'image') clip.fit = 'contain';
    placeClip(p, clip, trackId);
  });
  if (clip) select([clip.id]);
  return clip;
}

export function addSceneClip(sceneId, start, trackId, dur = 5) {
  const sc = SCENES[sceneId];
  if (!sc) return null;
  start = start ?? S.time;
  let clip;
  const params = {};
  for (const pr of sc.params || []) params[pr.key] = pr.default;
  edit('Add ' + sc.name, (p) => {
    clip = createClip('gen', null, start, dur, { name: sc.name, gen: { scene: sceneId, params } });
    if (sc.transparent) clip.blend = 'normal';
    placeClip(p, clip, trackId);
  });
  if (clip) select([clip.id]);
  return clip;
}

export function addTitleClip(presetId, start, trackId) {
  start = start ?? S.time;
  const pr = TITLE_PRESETS[presetId] || TITLE_PRESETS.basic;
  let clip;
  edit('Add title', (p) => {
    clip = createClip('title', null, start, 4, { name: 'Title: ' + pr.name, title: { ...defaultTitle(), ...deepClone(pr.t) } });
    placeClip(p, clip, trackId);
  });
  if (clip) { select([clip.id]); S.rightTab = 'title'; }
  return clip;
}

export function addSolidClip(color = '#2a3a5a', start, trackId) {
  start = start ?? S.time;
  let clip;
  edit('Add solid', (p) => {
    clip = createClip('solid', null, start, 5, { name: 'Solid', color });
    placeClip(p, clip, trackId);
  });
  if (clip) select([clip.id]);
  return clip;
}

export function addAdjustClip(start, trackId) {
  start = start ?? S.time;
  let clip;
  edit('Add adjustment layer', (p) => {
    const dur = Math.max(2, endTime() - start);
    clip = createClip('adjust', null, start, dur, { name: 'Adjustment Layer' });
    placeClip(p, clip, trackId);
  });
  if (clip) { select([clip.id]); S.rightTab = 'fx'; }
  return clip;
}

export function addSynthClip(synthId, start, trackId) {
  const info = MUSIC_BY_ID[synthId];
  if (!info) return null;
  start = start ?? S.time;
  let clip;
  edit('Add ' + info.name, (p) => {
    const m = ensureSynthMedia(p, synthId);
    clip = createClip('audio', null, start, info.duration, { media: m.id, name: info.name, mediaDur: info.duration });
    placeClip(p, clip, trackId);
  });
  if (clip) select([clip.id]);
  return clip;
}

// ---------- editing commands ----------
export function splitClipAt(project, clip, t) {
  const rel = t - clip.start;
  if (rel < 0.05 || clip.dur - rel < 0.05) return null;
  const right = deepClone(clip);
  right.id = uid('clp');
  right.fx.forEach((f) => (f.id = uid('fx')));
  // remap effect keyframe keys on right clip
  const keyMap = {};
  clip.fx.forEach((f, i) => (keyMap[f.id] = right.fx[i].id));
  const splitKf = (arr, side) => {
    const r = splitKeys(arr, rel);
    return side === 'l' ? r[0] : r[1];
  };
  const newKfL = {}, newKfR = {};
  for (const key in clip.kf) {
    const f = parseKey(key);
    const arr = clip.kf[key];
    newKfL[key] = splitKf(arr, 'l');
    const rk = f ? `fx.${keyMap[f.fx]}.${f.name}` : key;
    newKfR[rk] = splitKf(arr, 'r');
  }
  right.kf = newKfR;
  clip.kf = newKfL;
  right.start = t;
  right.dur = clip.dur - rel;
  right.in = clip.in + rel * clip.speed;
  clip.dur = rel;
  right.tin = { type: 'none', dur: 0.5 };
  clip.tout = { type: 'none', dur: 0.5 };
  right.fadeIn = 0;
  clip.fadeOut = 0;
  const idx = project.clips.indexOf(clip);
  project.clips.splice(idx + 1, 0, right);
  return right;
}


// ---- keyframe splitting that preserves easing curves ----
function cubicPoint(p, t) {
  // x1,y1,x2,y2 control points of a unit cubic bezier -> point at t
  const mt = 1 - t;
  return [3 * mt * mt * t * p[0] + 3 * mt * t * t * p[2] + t * t * t, 3 * mt * mt * t * p[1] + 3 * mt * t * t * p[3] + t * t * t];
}
function splitBezierEase(p, u0) {
  // find t0 where x(t0) = u0
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (cubicPoint(p, m)[0] < u0) lo = m; else hi = m; }
  const t0 = (lo + hi) / 2;
  const P = [[0, 0], [p[0], p[1]], [p[2], p[3]], [1, 1]];
  const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const P01 = lerp2(P[0], P[1], t0), P12 = lerp2(P[1], P[2], t0), P23 = lerp2(P[2], P[3], t0);
  const P012 = lerp2(P01, P12, t0), P123 = lerp2(P12, P23, t0), M = lerp2(P012, P123, t0);
  const r = (n) => Math.round(n * 1000) / 1000;
  const e0 = M[1];
  const left = Math.abs(e0) < 1e-4 || M[0] < 1e-4 ? null : [r(P01[0] / M[0]), r(P01[1] / e0), r(P012[0] / M[0]), r(P012[1] / e0)];
  const right = Math.abs(1 - e0) < 1e-4 || 1 - M[0] < 1e-4 ? null : [r((P123[0] - M[0]) / (1 - M[0])), r((P123[1] - e0) / (1 - e0)), r((P23[0] - M[0]) / (1 - M[0])), r((P23[1] - e0) / (1 - e0))];
  return { e0, left, right };
}
function splitKeys(arr, rel) {
  const eps = 1e-6;
  const before = arr.filter((k) => k.t < rel - eps), after = arr.filter((k) => k.t > rel + eps);
  const exact = arr.find((k) => Math.abs(k.t - rel) <= eps);
  const L = before.map((k) => ({ ...k })), R = after.map((k) => ({ ...k, t: k.t - rel }));
  if (exact) {
    L.push({ ...exact, t: rel });
    R.unshift({ ...exact, t: 0 });
  } else if (before.length && after.length) {
    const a = before[before.length - 1], b = after[0];
    const u0 = (rel - a.t) / (b.t - a.t);
    const name = a.e || 'easeInOut';
    const last = L[L.length - 1];
    const bz = name === 'bezier' ? a.b : BEZIER_PRESETS[name];
    if (name === 'hold') {
      L.push({ t: rel, v: a.v, e: 'linear' });
      R.unshift({ t: 0, v: a.v, e: 'hold' });
    } else if (bz) {
      const sp = splitBezierEase(bz, u0);
      const vb = a.v + (b.v - a.v) * sp.e0;
      if (sp.left) { last.e = 'bezier'; last.b = sp.left; } else { last.e = 'linear'; delete last.b; }
      L.push({ t: rel, v: vb, e: 'linear' });
      R.unshift(sp.right ? { t: 0, v: vb, e: 'bezier', b: sp.right } : { t: 0, v: vb, e: 'linear' });
    } else {
      // function easings (bounce / elastic): bake the two halves into short linear runs
      const N = 8;
      const val = (u) => a.v + (b.v - a.v) * ease(name, u);
      last.e = 'linear'; delete last.b;
      for (let i = 1; i < N; i++) L.push({ t: a.t + ((rel - a.t) * i) / N, v: val((u0 * i) / N), e: 'linear' });
      const vb = val(u0);
      L.push({ t: rel, v: vb, e: 'linear' });
      const bake = [{ t: 0, v: vb, e: 'linear' }];
      for (let i = 1; i < N; i++) bake.push({ t: ((b.t - rel) * i) / N, v: val(u0 + ((1 - u0) * i) / N), e: 'linear' });
      R.unshift(...bake);
    }
  } else if (before.length) {
    R.push({ t: 0, v: before[before.length - 1].v, e: 'linear' });
  } else if (after.length) {
    L.push({ t: 0, v: after[0].v, e: 'linear' });
  }
  return [L, R];
}

function paramAtArr(arr, t) {
  const c = { kf: { x: arr }, p: { x: 0 }, fx: [] };
  return paramAt(c, 'x', t);
}

export function splitAtPlayhead() {
  const t = S.time;
  let did = false;
  const targets = S.selection.length ? S.selection.map(clipById).filter(Boolean) : S.project.clips.filter((c) => t > c.start && t < clipEnd(c));
  edit('Split', (p) => {
    const ids = [];
    for (const c of targets) {
      const tr = trackById(c.track);
      if (tr && tr.lock) continue;
      if (t > c.start + 0.04 && t < clipEnd(c) - 0.04) {
        const r = splitClipAt(p, p.clips.find((x) => x.id === c.id), t);
        if (r) { ids.push(r.id); did = true; }
      }
    }
    if (ids.length) S.selection = ids;
  });
  if (!did) toast('Nothing to split at the playhead', 'warn', 1800);
}

export function deleteSelected() {
  if (!S.selection.length) return;
  const ids = new Set(S.selection);
  const locked = S.selection.map(clipById).filter((c) => c && trackById(c.track) && trackById(c.track).lock);
  edit('Delete', (p) => {
    p.clips = p.clips.filter((c) => !ids.has(c.id) || (trackById(c.track) && trackById(c.track).lock));
  });
  S.selection = locked.map((c) => c.id);
  if (locked.length) toast(`${locked.length} clip${locked.length > 1 ? 's' : ''} on locked tracks ${locked.length > 1 ? 'were' : 'was'} not deleted — unlock the track first`, 'warn', 4000);
}

export function rippleDeleteSelected() {
  if (!S.selection.length) return;
  const ids = new Set(S.selection);
  const lockedN = S.selection.map(clipById).filter((c) => c && trackById(c.track) && trackById(c.track).lock).length;
  if (lockedN) toast(`${lockedN} clip${lockedN > 1 ? 's' : ''} on locked tracks ${lockedN > 1 ? 'were' : 'was'} not deleted — unlock the track first`, 'warn', 4000);
  edit('Ripple delete', (p) => {
    const del = p.clips.filter((c) => ids.has(c.id) && !(p.tracks.find((t) => t.id === c.track) || {}).lock);
    const byTrack = new Map();
    for (const c of del) {
      if (!byTrack.has(c.track)) byTrack.set(c.track, []);
      byTrack.get(c.track).push([c.start, clipEnd(c)]);
    }
    const delIds = new Set(del.map((c) => c.id));
    p.clips = p.clips.filter((c) => !delIds.has(c.id));
    for (const [tid, ranges] of byTrack) {
      // merge ranges
      ranges.sort((a, b) => a[0] - b[0]);
      const merged = [];
      for (const r of ranges) {
        if (merged.length && r[0] <= merged[merged.length - 1][1] + 1e-6) merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], r[1]);
        else merged.push([...r]);
      }
      for (const c of p.clips) {
        if (c.track !== tid) continue;
        let shift = 0;
        for (const [a, b] of merged) if (c.start >= b - 1e-6) shift += b - a;
        c.start -= shift;
      }
    }
  });
  S.selection = [];
}

export function duplicateSelected() {
  if (!S.selection.length) return;
  const src = S.selection.map(clipById).filter(Boolean);
  const newIds = [];
  edit('Duplicate', (p) => {
    for (const c of src) {
      const n = deepClone(c);
      n.id = uid('clp');
      const idMap = {};
      n.fx.forEach((f, i) => { const o = f.id; f.id = uid('fx'); idMap[o] = f.id; });
      const kf = {};
      for (const k in n.kf) { const f = parseKey(k); kf[f ? `fx.${idMap[f.fx]}.${f.name}` : k] = n.kf[k]; }
      n.kf = kf;
      const end = Math.max(...src.map(clipEnd));
      const startMin = Math.min(...src.map((x) => x.start));
      n.start = c.start + (end - startMin);
      p.clips.push(n);
      newIds.push(n.id);
    }
  });
  S.selection = newIds;
}

let clipboard = null;
export function copySelected() {
  if (!S.selection.length) return;
  clipboard = S.selection.map(clipById).filter(Boolean).map((c) => deepClone(c));
  toast(`Copied ${clipboard.length} clip${clipboard.length > 1 ? 's' : ''}`, 'info', 1200);
}
export function pasteClips() {
  if (!clipboard || !clipboard.length) return;
  const base = Math.min(...clipboard.map((c) => c.start));
  const ids = [];
  edit('Paste', (p) => {
    for (const c0 of clipboard) {
      const c = deepClone(c0);
      c.id = uid('clp');
      const idMap = {};
      c.fx.forEach((f) => { const o = f.id; f.id = uid('fx'); idMap[o] = f.id; });
      const kf = {};
      for (const k in c.kf) { const f = parseKey(k); kf[f ? `fx.${idMap[f.fx]}.${f.name}` : k] = c.kf[k]; }
      c.kf = kf;
      c.start = S.time + (c0.start - base);
      const tr = p.tracks.find((t) => t.id === c.track);
      if (!tr || tr.lock) c.track = findTrackFor(p, c.type, c.start, c.dur);
      p.clips.push(c);
      ids.push(c.id);
    }
  });
  S.selection = ids;
  const pasted = S.project.clips.filter((c) => ids.includes(c.id));
  if (pasted.length) S.time = Math.max(...pasted.map(clipEnd));
}

export function detachAudio() {
  const c = selClip();
  if (!c || c.type !== 'video') return toast('Select a video clip with audio', 'warn');
  const m = S.project.media.find((x) => x.id === c.media);
  if (!m || !m.hasAudio) return toast('This clip has no audio track', 'warn');
  let nc;
  edit('Detach audio', (p) => {
    const cc = p.clips.find((x) => x.id === c.id);
    nc = createClip('audio', null, cc.start, cc.dur, { media: cc.media, name: cc.name + ' (audio)', in: cc.in, speed: cc.speed });
    nc.p.volume = cc.p.volume;
    cc.mute = true;
    placeClip(p, nc);
  });
  if (nc) select([nc.id]);
}

// ---------- parameters & keyframes ----------
export function setParam(clipId, key, value, opts = {}) {
  const live = opts.live;
  const apply = (p) => {
    const c = p.clips.find((x) => x.id === clipId);
    if (!c) return;
    if (typeof value === 'number') { const b = paramBounds(c, key); if (b) value = clamp(value, b[0], b[1]); }
    if (isAnimated(c, key)) {
      const local = clamp(S.time - c.start, 0, c.dur);
      setKeyframe(c, key, local, value);
    } else setBaseValue(c, key, value);
  };
  if (live) { apply(S.project); touch(); } else edit('Edit ' + (PARAMS[key]?.l || key), apply, { coalesce: 'p:' + clipId + key });
}

export function toggleKeyframe(clipId, key, value) {
  edit('Toggle keyframe', (p) => {
    const c = p.clips.find((x) => x.id === clipId);
    if (!c) return;
    const local = clamp(S.time - c.start, 0, c.dur);
    const i = kfIndexAt(c, key, local, 0.5 / p.fps);
    if (i >= 0) {
      const arr = c.kf[key];
      arr.splice(i, 1);
      if (!arr.length) {
        // keep the current value as the static value
        delete c.kf[key];
      }
    } else {
      const v = value !== undefined ? value : paramAt(c, key, local);
      setKeyframe(c, key, local, v);
    }
  });
}

export function clearKeyframes(clipId, key) {
  edit('Clear keyframes', (p) => {
    const c = p.clips.find((x) => x.id === clipId);
    if (!c || !c.kf[key]) return;
    const local = clamp(S.time - c.start, 0, c.dur);
    setBaseValue(c, key, paramAt(c, key, local));
    delete c.kf[key];
  });
}

export function setKfEase(clipId, key, index, ease, bez) {
  edit('Keyframe easing', (p) => {
    const c = p.clips.find((x) => x.id === clipId);
    const k = c && c.kf[key] && c.kf[key][index];
    if (!k) return;
    k.e = ease;
    if (bez) k.b = bez;
    else if (ease === 'bezier' && !k.b) k.b = [0.42, 0, 0.58, 1];
  });
}

export function jumpKeyframe(clipId, key, dir) {
  const c = clipById(clipId);
  if (!c || !c.kf[key]) return;
  const local = S.time - c.start;
  const eps = 0.5 / S.project.fps;
  const arr = c.kf[key];
  let k;
  if (dir > 0) k = arr.find((q) => q.t > local + eps);
  else k = [...arr].reverse().find((q) => q.t < local - eps);
  if (k) S.time = clamp(c.start + k.t, 0, endTime());
}

// ---------- effects ----------
export function addEffect(clipId, type, overrides) {
  edit('Add effect', (p) => {
    const c = p.clips.find((x) => x.id === clipId);
    if (c) c.fx.push(createEffect(type, overrides));
  });
  S.rightTab = 'fx';
}
export function addEffectToSelection(type) {
  const c = selClip();
  if (!c) return toast('Select a clip first, then add an effect', 'warn');
  if (c.type === 'audio') return toast('Effects apply to visual clips', 'warn');
  addEffect(c.id, type);
}
export function applyLook(lookId) {
  const c = selClip();
  if (!c) return toast('Select a clip first', 'warn');
  if (c.type === 'audio') return toast('Looks apply to visual clips', 'warn');
  const look = LOOKS[lookId];
  edit('Apply look: ' + look.name, (p) => {
    const cc = p.clips.find((x) => x.id === c.id);
    for (const [type, ov] of look.fx) cc.fx.push(createEffect(type, ov));
  });
  S.rightTab = 'fx';
}
export function removeEffect(clipId, fxId) {
  edit('Remove effect', (p) => {
    const c = p.clips.find((x) => x.id === clipId);
    if (!c) return;
    c.fx = c.fx.filter((f) => f.id !== fxId);
    for (const k of Object.keys(c.kf)) if (k.startsWith('fx.' + fxId + '.')) delete c.kf[k];
  });
}
export function moveEffect(clipId, fxId, dir) {
  edit('Reorder effect', (p) => {
    const c = p.clips.find((x) => x.id === clipId);
    const i = c.fx.findIndex((f) => f.id === fxId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= c.fx.length) return;
    [c.fx[i], c.fx[j]] = [c.fx[j], c.fx[i]];
  });
}
export function toggleEffect(clipId, fxId) {
  edit('Toggle effect', (p) => {
    const c = p.clips.find((x) => x.id === clipId);
    const f = c.fx.find((x) => x.id === fxId);
    if (f) f.on = !f.on;
  });
}

// ---------- transitions ----------
export function setTransition(clipId, side, type, dur) {
  edit('Set transition', (p) => {
    const c = p.clips.find((x) => x.id === clipId);
    if (!c) return;
    const t = side === 'in' ? c.tin : c.tout;
    if (type !== undefined) t.type = type;
    if (dur !== undefined) t.dur = Math.max(0.05, Math.min(dur, c.dur));
    if (type && type !== 'none' && !t.dur) t.dur = 0.6;
  }, { coalesce: 'tr' + clipId + side });
}

export function addTransitionBetween(aId, bId, type = 'fade', dur = 1) {
  edit('Add transition', (p) => {
    const a = p.clips.find((x) => x.id === aId), b = p.clips.find((x) => x.id === bId);
    if (!a || !b) return;
    const ov = Math.min(dur, a.dur * 0.9, b.dur * 0.9);
    const gap = b.start - clipEnd(a);
    // pull B back so that clips overlap by ov
    const shift = gap + ov;
    if (Math.abs(gap) < 0.5) {
      for (const c of p.clips) if (c.track === b.track && c.start >= b.start - 1e-6) c.start -= shift;
    }
    b.tin = { type, dur: ov };
    a.tout = { type: 'none', dur: 0.5 };
  });
}

// ---------- tracks ----------
export function toggleTrackFlag(id, flag) {
  edit('Track ' + flag, (p) => {
    const t = p.tracks.find((x) => x.id === id);
    if (t) t[flag] = !t[flag];
  });
}
export function renameTrack(id, name) {
  edit('Rename track', (p) => { const t = p.tracks.find((x) => x.id === id); if (t) t.name = name; }, { coalesce: 'rn' + id });
}
export function removeTrack(id) {
  const has = S.project.clips.some((c) => c.track === id);
  if (S.project.tracks.length <= 1) return toast('Keep at least one track', 'warn');
  edit('Remove track', (p) => {
    p.clips = p.clips.filter((c) => c.track !== id);
    p.tracks = p.tracks.filter((t) => t.id !== id);
  });
  if (has) toast('Track and its clips removed (Ctrl+Z to undo)', 'info');
}

// ---------- markers & range ----------
export function addMarker(t = S.time) {
  edit('Add marker', (p) => {
    if (!p.markers.some((m) => Math.abs(m.t - t) < 0.02)) p.markers.push({ id: uid('mk'), t, name: 'Marker ' + (p.markers.length + 1) });
    p.markers.sort((a, b) => a.t - b.t);
  });
}
export function removeMarker(id) {
  edit('Remove marker', (p) => { p.markers = p.markers.filter((m) => m.id !== id); });
}
export function setInPoint(t = S.time) {
  edit('Set in point', (p) => { p.inPoint = t; if (p.outPoint != null && p.outPoint <= t) p.outPoint = null; });
}
export function setOutPoint(t = S.time) {
  edit('Set out point', (p) => { p.outPoint = t; if (p.inPoint != null && p.inPoint >= t) p.inPoint = null; });
}
export function clearRange() {
  edit('Clear range', (p) => { p.inPoint = null; p.outPoint = null; });
}

// ---------- snapping ----------
export function snapPoints(excludeIds = []) {
  const ex = new Set(excludeIds);
  const pts = [0, S.time];
  for (const c of S.project.clips) {
    if (ex.has(c.id)) continue;
    pts.push(c.start, clipEnd(c));
  }
  for (const m of S.project.markers) pts.push(m.t);
  if (S.project.inPoint != null) pts.push(S.project.inPoint);
  if (S.project.outPoint != null) pts.push(S.project.outPoint);
  return pts;
}
export function snapTo(t, pts, thresholdPx = 8) {
  if (!S.snap) return { t, snapped: null };
  const th = thresholdPx / S.zoom;
  let best = null, bd = th;
  for (const p of pts) {
    const d = Math.abs(p - t);
    if (d < bd) { bd = d; best = p; }
  }
  return best === null ? { t, snapped: null } : { t: best, snapped: best };
}

// ---------- project lifecycle ----------
export function setProject(project, name = null) {
  S.project = project;
  S.selection = [];
  S.time = 0;
  S.playing = false;
  S.dirty = false;
  S.fileName = name;
  S.fileHandle = null;
  S.graphKey = null;
  resetHistory();
  S.rev++;
}

export function newProject() {
  setProject(createProject({ name: 'Untitled' }));
  S.startScreen = false;
  S.demoId = null;
}

export function updateProjectSettings(patch) {
  if ('name' in patch && !String(patch.name).trim()) patch = { ...patch, name: 'Untitled' };
  edit('Project settings', (p) => { Object.assign(p, patch); });
}

export { CLIP_COLORS };

import { uid, clamp } from './util.js';
import { evalKeyframes } from './easing.js';
import { EFFECTS, defaultEffectParams } from './effects.js';

export const FORMAT_VERSION = 1;

export const PARAMS = {
  x: { l: 'Position X', min: -2400, max: 2400, step: 1, def: 0, unit: 'px' },
  y: { l: 'Position Y', min: -1400, max: 1400, step: 1, def: 0, unit: 'px' },
  scaleX: { l: 'Scale X', min: 0, max: 500, step: 0.5, def: 100, unit: '%' },
  scaleY: { l: 'Scale Y', min: 0, max: 500, step: 0.5, def: 100, unit: '%' },
  rotation: { l: 'Rotation', min: -720, max: 720, step: 0.1, def: 0, unit: '°' },
  opacity: { l: 'Opacity', min: 0, max: 100, step: 0.5, def: 100, unit: '%' },
  anchorX: { l: 'Anchor X', min: -2000, max: 2000, step: 1, def: 0, unit: 'px' },
  anchorY: { l: 'Anchor Y', min: -2000, max: 2000, step: 1, def: 0, unit: 'px' },
  cropL: { l: 'Crop left', min: 0, max: 100, step: 0.1, def: 0, unit: '%' },
  cropR: { l: 'Crop right', min: 0, max: 100, step: 0.1, def: 0, unit: '%' },
  cropT: { l: 'Crop top', min: 0, max: 100, step: 0.1, def: 0, unit: '%' },
  cropB: { l: 'Crop bottom', min: 0, max: 100, step: 0.1, def: 0, unit: '%' },
  volume: { l: 'Volume', min: 0, max: 2, step: 0.01, def: 1, unit: '' },
};

export const BLEND_MODES = [
  ['normal', 'Normal'], ['add', 'Add'], ['screen', 'Screen'], ['multiply', 'Multiply'], ['overlay', 'Overlay'],
  ['softlight', 'Soft Light'], ['lighten', 'Lighten'], ['darken', 'Darken'], ['difference', 'Difference'], ['dodge', 'Colour Dodge'],
];
export const BLEND_INDEX = Object.fromEntries(BLEND_MODES.map((b, i) => [b[0], i]));

export const TRANSITIONS = [
  ['none', 'None'],
  ['fade', 'Cross Fade'],
  ['dipBlack', 'Fade to/from Black'],
  ['wipeR', 'Wipe Right'],
  ['wipeL', 'Wipe Left'],
  ['wipeU', 'Wipe Up'],
  ['wipeD', 'Wipe Down'],
  ['iris', 'Iris'],
  ['clock', 'Clock Wipe'],
  ['blinds', 'Blinds'],
  ['pixel', 'Pixel Dissolve'],
  ['slideL', 'Slide Left'],
  ['slideR', 'Slide Right'],
  ['slideU', 'Slide Up'],
  ['slideD', 'Slide Down'],
  ['zoomIn', 'Zoom In'],
  ['zoomOut', 'Zoom Out'],
  ['spin', 'Spin'],
  ['blur', 'Blur Dissolve'],
];

export const CLIP_COLORS = {
  video: '#2f6fd6', image: '#2f9d8f', audio: '#2f9e5e', gen: '#c9722a', title: '#8a55d6', solid: '#6b7686', adjust: '#d6458f',
};

export function createTrack(type, name) {
  return { id: uid('trk'), type, name, mute: false, solo: false, lock: false, hide: false };
}

export function createProject(opts = {}) {
  const p = {
    version: FORMAT_VERSION,
    name: opts.name || 'Untitled',
    width: opts.width || 1280,
    height: opts.height || 720,
    fps: opts.fps || 30,
    bg: opts.bg || '#000000',
    media: [],
    tracks: [],
    clips: [],
    markers: [],
    inPoint: null,
    outPoint: null,
    length: 0, // explicit minimum length
  };
  if (!opts.empty) {
    p.tracks.push(createTrack('video', 'V3'), createTrack('video', 'V2'), createTrack('video', 'V1'), createTrack('audio', 'A1'), createTrack('audio', 'A2'));
  }
  return p;
}

export function defaultProps() {
  const p = {};
  for (const k in PARAMS) p[k] = PARAMS[k].def;
  return p;
}

export function createClip(type, trackId, start, dur, extra = {}) {
  const c = {
    id: uid('clp'),
    track: trackId,
    type, // video | image | audio | gen | title | solid | adjust
    media: null,
    name: type,
    start,
    dur,
    in: 0,
    speed: 1,
    p: defaultProps(),
    kf: {},
    fx: [],
    blend: 'normal',
    fit: 'contain',
    fadeIn: 0,
    fadeOut: 0,
    mute: false,
    tin: { type: 'none', dur: 0.5 },
    tout: { type: 'none', dur: 0.5 },
    ...extra,
  };
  if (!extra.p) c.p = defaultProps();
  else c.p = { ...defaultProps(), ...extra.p };
  return c;
}

export function createEffect(type, overrides = {}) {
  return { id: uid('fx'), type, on: true, p: { ...defaultEffectParams(type), ...overrides } };
}

export const clipEnd = (c) => c.start + c.dur;

export function projectEnd(project) {
  let e = 0;
  for (const c of project.clips) e = Math.max(e, clipEnd(c));
  return Math.max(e, project.length || 0);
}

export function isVisualClip(c) {
  return c.type !== 'audio';
}

// ---- parameter access (supports keyframes) ----
export function parseKey(key) {
  if (key.startsWith('fx.')) {
    const i = key.indexOf('.', 3);
    return { fx: key.slice(3, i), name: key.slice(i + 1) };
  }
  return null;
}
export const fxKey = (fxId, name) => `fx.${fxId}.${name}`;

export function baseValue(clip, key) {
  const f = parseKey(key);
  if (f) {
    const e = clip.fx.find((x) => x.id === f.fx);
    return e ? e.p[f.name] : undefined;
  }
  return clip.p[key];
}

export function setBaseValue(clip, key, v) {
  const f = parseKey(key);
  if (f) {
    const e = clip.fx.find((x) => x.id === f.fx);
    if (e) e.p[f.name] = v;
  } else clip.p[key] = v;
}

// t = time relative to clip start (timeline seconds)
export function paramAt(clip, key, t) {
  const k = clip.kf[key];
  if (k && k.length) return evalKeyframes(k, t);
  return baseValue(clip, key);
}

export function isAnimated(clip, key) {
  const k = clip.kf[key];
  return !!(k && k.length);
}

export function kfIndexAt(clip, key, t, eps = 1e-3) {
  const k = clip.kf[key];
  if (!k) return -1;
  return k.findIndex((q) => Math.abs(q.t - t) < eps);
}

export function setKeyframe(clip, key, t, v, ease) {
  if (!clip.kf[key]) clip.kf[key] = [];
  const arr = clip.kf[key];
  const i = arr.findIndex((q) => Math.abs(q.t - t) < 1e-3);
  if (i >= 0) {
    arr[i].v = v;
    if (ease) arr[i].e = ease;
  } else {
    arr.push({ t, v, e: ease || 'easeInOut' });
    arr.sort((a, b) => a.t - b.t);
  }
}

export function removeKeyframeAt(clip, key, t) {
  const arr = clip.kf[key];
  if (!arr) return;
  const i = arr.findIndex((q) => Math.abs(q.t - t) < 1e-3);
  if (i >= 0) arr.splice(i, 1);
  if (!arr.length) delete clip.kf[key];
}

// Convenience used by demos: kf(clip,'scaleX',[[t,v,ease],...])
export function addKeys(clip, key, list) {
  for (const [t, v, e] of list) setKeyframe(clip, key, t, v, e);
}

export function clipLabelColor(c) {
  return CLIP_COLORS[c.type] || '#556';
}

export function activeClipsAt(project, t) {
  return project.clips.filter((c) => t >= c.start - 1e-6 && t < clipEnd(c) - 1e-6);
}

export function trackIndex(project, id) {
  return project.tracks.findIndex((t) => t.id === id);
}

export function describeEffect(type) {
  return EFFECTS[type];
}

export function paramBounds(clip, key) {
  const f = parseKey(key);
  if (f) {
    const fx = clip.fx.find((x) => x.id === f.fx);
    const pd = fx && EFFECTS[fx.type].params.find((p) => p.k === f.name);
    return pd && pd.type === 'range' ? [pd.min, pd.max] : null;
  }
  const d = PARAMS[key];
  return d ? [d.min, d.max] : null;
}

export function clampParam(key, v) {
  const d = PARAMS[key];
  if (!d) return v;
  return clamp(v, d.min, d.max);
}

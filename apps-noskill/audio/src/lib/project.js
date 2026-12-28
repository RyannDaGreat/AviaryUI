// Project data model + pure editing operations.
// Times are integer samples at project rate. Audio lives in immutable-ish Sources (by id);
// clips reference a slice of a Source, so cut/split/trim/shift are non-destructive.

let counter = 0;
export function uid(prefix = '') {
  counter++;
  return prefix + counter.toString(36) + Math.floor(Math.random() * 46656).toString(36);
}

// ---------------------------------------------------------------- sources
export const SRC = new Map();

export class Source {
  constructor(ch, length) {
    this.id = uid('s');
    this.ch = ch; // Float32Array[] (1 or 2)
    this.length = length ?? ch[0].length;
    this.pyr = null;
    this.live = false;
    this.rev = 0;
  }
}

export function addSource(ch, length) {
  const s = new Source(ch, length);
  SRC.set(s.id, s);
  return s;
}
export function getSource(id) {
  return SRC.get(id);
}
export function registerSource(src) {
  SRC.set(src.id, src);
  return src;
}

// ---------------------------------------------------------------- constructors
export const TRACK_COLORS = ['#4cc9f0', '#f72585', '#b8f35b', '#ffb703', '#a78bfa', '#2ec4b6', '#ff7b54', '#7aa2ff'];

export function newProject(sampleRate = 44100) {
  return { name: 'Untitled', sampleRate, tracks: [], labels: [] };
}

export function newTrack(name, colorIdx = 0, extra = {}) {
  return {
    id: uid('t'),
    name,
    color: colorIdx % TRACK_COLORS.length,
    gain: 0, // dB
    pan: 0,
    mute: false,
    solo: false,
    view: 'wave',
    height: 128,
    clips: [],
    ...extra,
  };
}

export function newClip(srcId, start, off, len, extra = {}) {
  return {
    id: uid('c'),
    srcId,
    start,
    off,
    len,
    gain: 1,
    fadeIn: 0,
    fadeOut: 0,
    fiShape: 'lin',
    foShape: 'lin',
    env: null,
    name: '',
    ...extra,
  };
}

export function cloneClip(c) {
  return { ...c, id: uid('c'), env: c.env ? c.env.map((p) => ({ ...p })) : null };
}

export const clipEnd = (c) => c.start + c.len;

export function projectLength(p) {
  let m = 0;
  for (const t of p.tracks) for (const c of t.clips) m = Math.max(m, clipEnd(c));
  return m;
}

export function trackChannels(track) {
  let n = 1;
  for (const c of track.clips) {
    const s = SRC.get(c.srcId);
    if (s && s.ch.length > n) n = s.ch.length;
  }
  return Math.min(2, n);
}

// ---------------------------------------------------------------- gain functions
export function fadeCurve(shape, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  switch (shape) {
    case 'exp': return x * x;
    case 'log': return 1 - (1 - x) * (1 - x);
    case 'scurve': return 0.5 - 0.5 * Math.cos(Math.PI * x);
    default: return x;
  }
}

export function envAt(env, x) {
  const n = env.length;
  if (!n) return 1;
  if (x <= env[0].t) return env[0].g;
  if (x >= env[n - 1].t) return env[n - 1].g;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (env[mid].t <= x) lo = mid; else hi = mid;
  }
  const a = env[lo], b = env[hi];
  const d = b.t - a.t;
  return d <= 0 ? b.g : a.g + ((b.g - a.g) * (x - a.t)) / d;
}

export function clipGainAt(c, x) {
  let g = c.gain;
  if (c.fadeIn > 0 && x < c.fadeIn) g *= fadeCurve(c.fiShape, x / c.fadeIn);
  const fo = c.len - x;
  if (c.fadeOut > 0 && fo < c.fadeOut) g *= fadeCurve(c.foShape, fo / c.fadeOut);
  if (c.env && c.env.length) g *= envAt(c.env, x);
  return g;
}

export function clipHasShaping(c) {
  return c.gain !== 1 || c.fadeIn > 0 || c.fadeOut > 0 || (c.env && c.env.length > 0);
}

// Convert fade-in and/or fade-out into envelope breakpoints (used when a cut falls inside a fade).
function bakeFades(c, doIn, doOut) {
  const pts = [];
  const N = 32;
  const base = c.env && c.env.length ? c.env : null;
  const ts = new Set([0, c.len]);
  if (base) for (const p of base) ts.add(p.t);
  if (doIn && c.fadeIn > 0) for (let i = 0; i <= N; i++) ts.add(Math.round((c.fadeIn * i) / N));
  if (doOut && c.fadeOut > 0) for (let i = 0; i <= N; i++) ts.add(Math.round(c.len - c.fadeOut + (c.fadeOut * i) / N));
  const arr = [...ts].filter((t) => t >= 0 && t <= c.len).sort((a, b) => a - b);
  for (const t of arr) {
    let g = base ? envAt(base, t) : 1;
    if (doIn && c.fadeIn > 0 && t < c.fadeIn) g *= fadeCurve(c.fiShape, t / c.fadeIn);
    const fo = c.len - t;
    if (doOut && c.fadeOut > 0 && fo < c.fadeOut) g *= fadeCurve(c.foShape, fo / c.fadeOut);
    pts.push({ t, g });
  }
  c.env = pts;
  if (doIn) c.fadeIn = 0;
  if (doOut) c.fadeOut = 0;
}

// Split clip at relative sample `at` (0 < at < len). Returns [left, right] (new objects).
export function splitClip(c, at) {
  const src = cloneClip(c);
  if (src.fadeIn > at) bakeFades(src, true, false);
  if (src.fadeOut > src.len - at) bakeFades(src, false, true);
  const L = { ...src, id: uid('c'), len: at, fadeOut: 0, env: null };
  const R = { ...src, id: uid('c'), start: src.start + at, off: src.off + at, len: src.len - at, fadeIn: 0, env: null };
  if (src.env && src.env.length) {
    const g = envAt(src.env, at);
    L.env = src.env.filter((p) => p.t < at).map((p) => ({ ...p }));
    L.env.push({ t: at, g });
    R.env = [{ t: 0, g }];
    for (const p of src.env) if (p.t > at) R.env.push({ t: p.t - at, g: p.g });
  }
  return [L, R];
}

// ---------------------------------------------------------------- track editing
export function sortClips(track) {
  track.clips.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
}

// Make sure no clip straddles time t.
export function splitTrackAt(track, t) {
  const out = [];
  for (const c of track.clips) {
    if (c.start < t && clipEnd(c) > t) {
      const [l, r] = splitClip(c, t - c.start);
      out.push(l, r);
    } else out.push(c);
  }
  track.clips = out;
}

export function deleteRange(track, a, b, ripple) {
  if (b <= a) return;
  splitTrackAt(track, a);
  splitTrackAt(track, b);
  const keep = [];
  for (const c of track.clips) {
    if (c.start >= a && clipEnd(c) <= b) continue;
    if (ripple && c.start >= b) c.start -= b - a;
    keep.push(c);
  }
  track.clips = keep;
  sortClips(track);
}

// Copy of clips intersecting [a,b), cropped, with start relative to a.
export function copyRange(track, a, b) {
  const out = [];
  for (const c0 of track.clips) {
    if (clipEnd(c0) <= a || c0.start >= b) continue;
    let pieces = [c0];
    if (c0.start < a) pieces = splitClip(pieces[0], a - c0.start).slice(1);
    let mid = pieces[pieces.length - 1];
    if (clipEnd(mid) > b) mid = splitClip(mid, b - mid.start)[0];
    const n = cloneClip(mid);
    n.start -= a;
    out.push(n);
  }
  return out;
}

// Insert clips (start relative to 0) at t into the track. len = length of inserted material.
export function insertClips(track, t, clips, len, ripple) {
  if (ripple) {
    splitTrackAt(track, t);
    for (const c of track.clips) if (c.start >= t) c.start += len;
  } else {
    deleteRange(track, t, t + len, false);
  }
  for (const c of clips) {
    const n = cloneClip(c);
    n.start += t;
    track.clips.push(n);
  }
  sortClips(track);
}

export function trimTrack(track, a, b) {
  deleteRange(track, b, Math.max(b, projectEndOfTrack(track)), false);
  deleteRange(track, 0, a, false);
}
function projectEndOfTrack(track) {
  let m = 0;
  for (const c of track.clips) m = Math.max(m, clipEnd(c));
  return m;
}

// ---------------------------------------------------------------- rendering clips to PCM
export function readClip(c, rel0, rel1, nch) {
  // Returns Float32Array[nch] with clip audio (gain/fades/env applied) for clip-relative [rel0, rel1)
  const src = SRC.get(c.srcId);
  const n = Math.max(0, rel1 - rel0);
  const out = [];
  for (let k = 0; k < nch; k++) out.push(new Float32Array(n));
  if (!src || n === 0) return out;
  const shaped = clipHasShaping(c);
  const hasEnv = c.env && c.env.length;
  for (let k = 0; k < nch; k++) {
    const data = src.ch[Math.min(k, src.ch.length - 1)];
    const o = out[k];
    const base = c.off + rel0;
    if (!shaped) {
      for (let i = 0; i < n; i++) o[i] = data[base + i] || 0;
    } else if (!hasEnv && c.fadeIn === 0 && c.fadeOut === 0) {
      const g = c.gain;
      for (let i = 0; i < n; i++) o[i] = (data[base + i] || 0) * g;
    } else {
      for (let i = 0; i < n; i++) o[i] = (data[base + i] || 0) * clipGainAt(c, rel0 + i);
    }
  }
  return out;
}

// Mix every clip of a track in [a,b) to PCM (no track gain/pan). nch: 1 or 2
export function renderRange(track, a, b, nch) {
  const n = Math.max(0, b - a);
  nch = nch || trackChannels(track);
  const out = [];
  for (let k = 0; k < nch; k++) out.push(new Float32Array(n));
  for (const c of track.clips) {
    const s = Math.max(a, c.start), e = Math.min(b, clipEnd(c));
    if (e <= s) continue;
    const pcm = readClip(c, s - c.start, e - c.start, nch);
    for (let k = 0; k < nch; k++) {
      const o = out[k], p = pcm[k];
      const base = s - a;
      for (let i = 0; i < p.length; i++) o[base + i] += p[i];
    }
  }
  return out;
}

export function peakOfChans(chans) {
  let m = 0;
  for (const ch of chans) for (let i = 0; i < ch.length; i++) { const v = ch[i] < 0 ? -ch[i] : ch[i]; if (v > m) m = v; }
  return m;
}

// ---------------------------------------------------------------- labels
export function shiftLabels(project, from, delta, rangeEnd) {
  // After removing [from, rangeEnd) with ripple (delta<0) or inserting at `from` (delta>0)
  for (const l of project.labels) {
    if (delta < 0) {
      const cut = -delta;
      const fix = (t) => (t >= from + cut ? t - cut : t > from ? from : t);
      l.start = fix(l.start);
      l.end = fix(l.end);
    } else {
      if (l.start >= from) l.start += delta;
      if (l.end >= from) l.end += delta;
    }
  }
}

// ---------------------------------------------------------------- garbage collection
export function collectSourceIds(project, set = new Set()) {
  for (const t of project.tracks) for (const c of t.clips) set.add(c.srcId);
  return set;
}

export function gcSources(keepSets) {
  const keep = new Set();
  for (const s of keepSets) for (const id of s) keep.add(id);
  for (const id of [...SRC.keys()]) if (!keep.has(id)) SRC.delete(id);
}

export function deepCopy(o) {
  return JSON.parse(JSON.stringify(o));
}

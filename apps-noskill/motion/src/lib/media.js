// Media store: blobs, decoded audio, waveform peaks, thumbnails, bitmaps.
import { uid } from './util.js';
import { renderMusic, MUSIC_BY_ID } from './gen/music.js';
import { SCENES } from './gen/scenes.js';
import { drawTitle } from './titles.js';

export const mediaStore = new Map(); // mediaId -> { blob, url, audioP, peaks, bitmapP, thumb }

let decodeCtx = null;
function getDecodeCtx() {
  if (!decodeCtx) {
    const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    decodeCtx = new AC(2, 1, 48000);
  }
  return decodeCtx;
}

export function kindFromFile(file) {
  const t = file.type || '';
  if (t.startsWith('video/')) return 'video';
  if (t.startsWith('audio/')) return 'audio';
  if (t.startsWith('image/')) return 'image';
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (['mp4', 'webm', 'mov', 'mkv', 'm4v', 'ogv'].includes(ext)) return 'video';
  if (['mp3', 'wav', 'ogg', 'oga', 'm4a', 'aac', 'flac', 'opus'].includes(ext)) return 'audio';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'avif'].includes(ext)) return 'image';
  return null;
}

function loadVideoMeta(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.playsInline = true;
    const to = setTimeout(() => reject(new Error('Timed out reading video metadata')), 15000);
    v.onloadedmetadata = () => {
      clearTimeout(to);
      resolve({ dur: v.duration, w: v.videoWidth, h: v.videoHeight });
    };
    v.onerror = () => {
      clearTimeout(to);
      reject(new Error('This browser cannot decode that video file.'));
    };
    v.src = url;
  });
}

function loadAudioMeta(url) {
  return new Promise((resolve, reject) => {
    const a = document.createElement('audio');
    a.preload = 'metadata';
    const to = setTimeout(() => reject(new Error('Timed out reading audio metadata')), 15000);
    a.onloadedmetadata = () => { clearTimeout(to); resolve({ dur: a.duration }); };
    a.onerror = () => { clearTimeout(to); reject(new Error('This browser cannot decode that audio file.')); };
    a.src = url;
  });
}

export async function importBlob(blob, name, kindHint) {
  const kind = kindHint || kindFromFile(Object.assign(blob, { name: name || blob.name || '' }));
  if (!kind) throw new Error(`Unsupported file type: ${name}`);
  const url = URL.createObjectURL(blob);
  const id = uid('med');
  const entry = { id, name: name || 'media', kind, dur: 0, w: 0, h: 0, hasAudio: false, size: blob.size, mime: blob.type || '', embedded: true };
  const st = { blob, url, audioP: null, peaks: null, bitmapP: null, thumb: null };
  try {
    if (kind === 'video') {
      const m = await loadVideoMeta(url);
      entry.dur = isFinite(m.dur) ? m.dur : 0; entry.w = m.w; entry.h = m.h;
      mediaStore.set(id, st);
      const buf = await loadMediaAudio(id).catch(() => null);
      entry.hasAudio = !!buf;
      if (!isFinite(m.dur) || m.dur === 0) entry.dur = buf ? buf.duration : 5;
    } else if (kind === 'audio') {
      mediaStore.set(id, st);
      const buf = await loadMediaAudio(id);
      if (!buf) throw new Error('This browser cannot decode that audio file.');
      entry.dur = buf.duration; entry.hasAudio = true;
    } else {
      const bmp = await createImageBitmap(blob);
      let b = bmp;
      if (Math.max(bmp.width, bmp.height) > 4096) {
        const s = 4096 / Math.max(bmp.width, bmp.height);
        b = await createImageBitmap(blob, { resizeWidth: Math.round(bmp.width * s), resizeHeight: Math.round(bmp.height * s), resizeQuality: 'high' });
      }
      entry.w = b.width; entry.h = b.height; entry.dur = 5;
      st.bitmapP = Promise.resolve(b);
      mediaStore.set(id, st);
    }
  } catch (e) {
    URL.revokeObjectURL(url);
    mediaStore.delete(id);
    throw e;
  }
  return entry;
}

// Restore a media record's blob when loading a project file.
export function restoreMedia(entry, blob) {
  const url = URL.createObjectURL(blob);
  const st = { blob, url, audioP: null, peaks: null, bitmapP: null, thumb: null };
  if (entry.kind === 'image') st.bitmapP = createImageBitmap(blob).catch(() => null);
  mediaStore.set(entry.id, st);
}

export function ensureSynthStore(entry) {
  if (!mediaStore.has(entry.id)) mediaStore.set(entry.id, { blob: null, url: null, audioP: null, peaks: null, bitmapP: null, thumb: null });
}

export function loadMediaAudio(id, entry) {
  let st = mediaStore.get(id);
  if (!st) return Promise.resolve(null);
  if (!st.audioP) {
    if (entry && entry.synth) {
      st.audioP = renderMusic(entry.synth).then((b) => { st.peaks = computePeaks(b); return b; });
    } else if (st.blob) {
      st.audioP = st.blob.arrayBuffer().then((ab) => getDecodeCtx().decodeAudioData(ab)).then((b) => { st.peaks = computePeaks(b); return b; }).catch(() => null);
    } else st.audioP = Promise.resolve(null);
  }
  return st.audioP;
}

export const PEAK_RATE = 100;
function computePeaks(buf) {
  const n = Math.ceil(buf.duration * PEAK_RATE);
  const out = new Float32Array(n * 2);
  const chs = [];
  for (let c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c));
  const per = buf.sampleRate / PEAK_RATE;
  for (let i = 0; i < n; i++) {
    let mn = 0, mx = 0;
    const s0 = Math.floor(i * per), s1 = Math.min(buf.length, Math.floor((i + 1) * per));
    const step = Math.max(1, Math.floor((s1 - s0) / 24));
    for (const d of chs) {
      for (let s = s0; s < s1; s += step) {
        const v = d[s];
        if (v < mn) mn = v;
        if (v > mx) mx = v;
      }
    }
    out[i * 2] = mn; out[i * 2 + 1] = mx;
  }
  return out;
}

export function getPeaks(id) {
  const st = mediaStore.get(id);
  return st ? st.peaks : null;
}

export function getBitmap(id) {
  const st = mediaStore.get(id);
  if (!st) return null;
  if (!st.bitmapP && st.blob) st.bitmapP = createImageBitmap(st.blob).catch(() => null);
  return st.bitmapP;
}

// GPU-ready bitmap: ImageBitmaps ignore UNPACK_FLIP_Y / PREMULTIPLY at upload time, so bake both in here.
export function getGLBitmap(id) {
  const st = mediaStore.get(id);
  if (!st || !st.blob) return null;
  if (!st.glBitmapP) {
    st.glBitmapP = getBitmap(id).then(async (b) => {
      if (!b) return null;
      const opts = { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' };
      const m = Math.max(b.width, b.height);
      if (m > 4096) { const k = 4096 / m; opts.resizeWidth = Math.round(b.width * k); opts.resizeHeight = Math.round(b.height * k); opts.resizeQuality = 'high'; }
      return createImageBitmap(st.blob, opts).catch(() => null);
    });
  }
  return st.glBitmapP;
}

export function mediaUrl(id) {
  const st = mediaStore.get(id);
  return st ? st.url : null;
}

export function mediaBlob(id) {
  const st = mediaStore.get(id);
  return st ? st.blob : null;
}

// ---- thumbnails ----
const thumbCache = new Map();

export function sceneThumb(sceneId, params, t = 1.2, w = 192, h = 108) {
  const key = `s|${sceneId}|${JSON.stringify(params || {})}|${t}|${w}`;
  if (thumbCache.has(key)) return thumbCache.get(key);
  const sc = SCENES[sceneId];
  if (!sc) return '';
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (sc.transparent) {
    ctx.fillStyle = '#1b2433';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#26324a';
    for (let y = 0; y < h; y += 12) for (let x = (y / 12) % 2 ? 0 : 12; x < w; x += 24) ctx.fillRect(x, y, 12, 12);
  }
  try {
    sc.draw(ctx, t, w, h, { ...(params || {}) });
  } catch (e) { /* ignore */ }
  const url = c.toDataURL('image/jpeg', 0.7);
  thumbCache.set(key, url);
  return url;
}

export function titleThumb(title, w = 192, h = 108) {
  const key = 't|' + JSON.stringify(title) + w;
  if (thumbCache.has(key)) return thumbCache.get(key);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#1d2a44'); g.addColorStop(1, '#0d1424');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const tt = { ...title, inAnim: 'none', outAnim: 'none' };
  drawTitle(ctx, w, h, tt, 99, 100);
  const url = c.toDataURL('image/png');
  thumbCache.set(key, url);
  return url;
}

export function videoThumb(id, w = 192, h = 108) {
  const key = 'v|' + id;
  if (thumbCache.has(key)) return Promise.resolve(thumbCache.get(key));
  const url = mediaUrl(id);
  if (!url) return Promise.resolve('');
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.muted = true; v.preload = 'auto'; v.playsInline = true;
    const done = (r) => { thumbCache.set(key, r); resolve(r); };
    const to = setTimeout(() => done(''), 8000);
    v.onloadeddata = () => { v.currentTime = Math.min(0.2, (v.duration || 1) / 2); };
    v.onseeked = () => {
      clearTimeout(to);
      const c = document.createElement('canvas');
      const ar = v.videoWidth / v.videoHeight || 16 / 9;
      c.width = w; c.height = Math.round(w / ar);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      done(c.toDataURL('image/jpeg', 0.7));
    };
    v.onerror = () => { clearTimeout(to); done(''); };
    v.src = url;
  });
}

export async function imageThumb(id, w = 192) {
  const key = 'i|' + id;
  if (thumbCache.has(key)) return thumbCache.get(key);
  const bmp = await getBitmap(id);
  if (!bmp) return '';
  const c = document.createElement('canvas');
  const ar = bmp.width / bmp.height;
  c.width = w; c.height = Math.round(w / ar);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const u = c.toDataURL('image/jpeg', 0.7);
  thumbCache.set(key, u);
  return u;
}

export const synthInfo = (synthId) => MUSIC_BY_ID[synthId];

// Playback engine (Web Audio), offline mixdown, meters.
import { SRC, readClip, clipEnd } from './project.js';

export const dbToLin = (db) => Math.pow(10, db / 20);
export const linToDb = (l) => 20 * Math.log10(Math.max(1e-9, l));

export const engine = {
  ctx: null,
  rate: 44100,
  master: null,
  anaL: null,
  anaR: null,
  bufL: null,
  bufR: null,
  playing: false,
  paused: false,
  sinkId: '',
  session: null,
  preview: null,
  onEnded: null,
  error: null,
};

export function audioSupported() {
  return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
}

export function ensureContext(rate) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) throw new Error('This browser has no Web Audio support.');
  if (engine.ctx && engine.ctx.state !== 'closed' && engine.rate === rate) {
    return engine.ctx;
  }
  if (engine.ctx) { try { engine.ctx.close(); } catch { /* ignore */ } }
  let ctx;
  try {
    ctx = new AC({ sampleRate: rate, latencyHint: 'interactive' });
  } catch {
    ctx = new AC({ latencyHint: 'interactive' });
  }
  engine.ctx = ctx;
  engine.rate = rate;
  const master = ctx.createGain();
  const split = ctx.createChannelSplitter(2);
  const aL = ctx.createAnalyser(), aR = ctx.createAnalyser();
  aL.fftSize = aR.fftSize = 1024;
  aL.smoothingTimeConstant = aR.smoothingTimeConstant = 0;
  master.connect(ctx.destination);
  master.connect(split);
  split.connect(aL, 0);
  split.connect(aR, 1);
  engine.master = master;
  engine.anaL = aL;
  engine.anaR = aR;
  engine.bufL = new Float32Array(aL.fftSize);
  engine.bufR = new Float32Array(aR.fftSize);
  if (engine.sinkId && ctx.setSinkId) ctx.setSinkId(engine.sinkId).catch(() => {});
  return ctx;
}

export async function resumeContext() {
  const ctx = engine.ctx;
  if (ctx && ctx.state === 'suspended') {
    try { await ctx.resume(); } catch { /* ignore */ }
  }
}

export async function setOutputDevice(id) {
  engine.sinkId = id;
  if (engine.ctx && engine.ctx.setSinkId) await engine.ctx.setSinkId(id);
}

// ------------------------------------------------------------ clip buffers
const bufCache = new Map();
function clipKey(c, a, b) {
  return [c.srcId, c.off, c.len, c.gain, c.fadeIn, c.fadeOut, c.fiShape, c.foShape, a, b, c.env ? c.env.map((p) => p.t + ':' + p.g).join(',') : ''].join('|');
}

function clipBuffer(ctxLike, c, a, b, rate) {
  const src = SRC.get(c.srcId);
  if (!src) return null;
  const key = clipKey(c, a, b) + '@' + rate + ':' + (src.live ? src.length : 0);
  let buf = bufCache.get(key);
  if (buf) { bufCache.delete(key); bufCache.set(key, buf); return buf; }
  const nch = Math.min(2, src.ch.length);
  const pcm = readClip(c, a, b, nch);
  buf = ctxLike.createBuffer(nch, Math.max(1, b - a), rate);
  for (let k = 0; k < nch; k++) buf.copyToChannel(pcm[k], k);
  bufCache.set(key, buf);
  let total = 0;
  for (const v of bufCache.values()) total += v.length * v.numberOfChannels * 4;
  while (total > 300e6 && bufCache.size > 1) {
    const k0 = bufCache.keys().next().value;
    const v = bufCache.get(k0);
    total -= v.length * v.numberOfChannels * 4;
    bufCache.delete(k0);
  }
  return buf;
}

export function clearBufferCache() {
  bufCache.clear();
}

// ------------------------------------------------------------ graph builder
function anySolo(project) {
  return project.tracks.some((t) => t.solo);
}

export function trackAudible(project, t, solo = anySolo(project)) {
  return solo ? t.solo : !t.mute;
}

function buildTrackNodes(ctx, dest, project) {
  const solo = anySolo(project);
  const nodes = new Map();
  for (const t of project.tracks) {
    const g = ctx.createGain();
    g.gain.value = trackAudible(project, t, solo) ? dbToLin(t.gain) : 0;
    let tail = g;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, t.pan || 0));
      g.connect(p);
      tail = p;
      nodes.set(t.id, { g, p });
    } else nodes.set(t.id, { g, p: null });
    tail.connect(dest);
  }
  return nodes;
}

// Schedule all clips of the project for the region [from, to) so that timeline `from` plays at ctx time `when`.
function scheduleRegion(ctx, project, nodes, from, to, when, rate, collect) {
  for (const t of project.tracks) {
    const n = nodes.get(t.id);
    if (!n) continue;
    for (const c of t.clips) {
      const s = Math.max(from, c.start), e = Math.min(to, clipEnd(c));
      if (e <= s) continue;
      const a = s - c.start, b = e - c.start;
      const buf = clipBuffer(ctx, c, a, b, rate);
      if (!buf) continue;
      const bs = ctx.createBufferSource();
      bs.buffer = buf;
      bs.connect(n.g);
      bs.start(when + (s - from) / rate);
      collect.push(bs);
    }
  }
}

// ------------------------------------------------------------ playback
export function getPosition() {
  const s = engine.session;
  if (!s) return null;
  if (engine.paused) return s.pausedAt;
  const ctx = engine.ctx;
  const lat = Math.min(0.25, (ctx.outputLatency || 0));
  let el = Math.max(0, (ctx.currentTime - s.t0 - lat) * engine.rate);
  if (s.loop) {
    const dur = s.to - s.from;
    return s.from + (el % dur);
  }
  return Math.min(s.to, s.from + el);
}

export function play(project, from, to, loop = false) {
  const ctx = ensureContext(project.sampleRate);
  stopPreview();
  stop(true);
  const rate = engine.rate;
  const dest = engine.master;
  const nodes = buildTrackNodes(ctx, dest, project);
  const s = { from, to, loop, nodes, srcs: [], t0: ctx.currentTime + 0.06, nextIter: 1, timer: 0, project, pausedAt: from };
  engine.session = s;
  engine.playing = true;
  engine.paused = false;
  resumeContext();
  scheduleRegion(ctx, project, nodes, from, to, s.t0, rate, s.srcs);
  const dur = (to - from) / rate;
  s.timer = setInterval(() => {
    if (!engine.session || engine.session !== s) return;
    if (s.loop) {
      while (s.t0 + s.nextIter * dur - ctx.currentTime < 1.2) {
        scheduleRegion(ctx, s.project, s.nodes, s.from, s.to, s.t0 + s.nextIter * dur, rate, s.srcs);
        s.nextIter++;
      }
      if (s.srcs.length > 400) s.srcs.splice(0, s.srcs.length - 200);
    } else if (ctx.currentTime - s.t0 >= dur + 0.05 && !engine.paused) {
      stop(false, true);
    }
  }, 25);
}

export function updateMix(project) {
  const s = engine.session;
  if (!s) return;
  const solo = anySolo(project);
  for (const t of project.tracks) {
    const n = s.nodes.get(t.id);
    if (!n) continue;
    const now = engine.ctx.currentTime;
    n.g.gain.setTargetAtTime(trackAudible(project, t, solo) ? dbToLin(t.gain) : 0, now, 0.01);
    if (n.p) n.p.pan.setTargetAtTime(Math.max(-1, Math.min(1, t.pan || 0)), now, 0.01);
  }
}

export function pause() {
  const s = engine.session;
  if (!s || engine.paused) return;
  s.pausedAt = getPosition();
  engine.paused = true;
  engine.ctx.suspend();
}
export async function resume() {
  if (engine.session && engine.paused) {
    engine.paused = false;
    await engine.ctx.resume();
  }
}

export function stop(silent = false, ended = false) {
  const s = engine.session;
  if (s) {
    clearInterval(s.timer);
    for (const b of s.srcs) { try { b.stop(); } catch { /* not started */ } try { b.disconnect(); } catch { /* ignore */ } }
    for (const n of s.nodes.values()) { try { n.g.disconnect(); n.p && n.p.disconnect(); } catch { /* ignore */ } }
    s.stopPos = getPosition();
    engine.session = null;
  }
  if (engine.paused && engine.ctx) { engine.ctx.resume().catch(() => {}); }
  engine.paused = false;
  const wasPlaying = engine.playing;
  engine.playing = false;
  if (wasPlaying && !silent && engine.onEnded) engine.onEnded(s ? s.stopPos : 0, ended);
  return s ? s.stopPos : 0;
}

// ------------------------------------------------------------ preview of processed audio
export function playPreview(chans, rate, onEnd) {
  stop(true);
  stopPreview();
  const ctx = ensureContext(engine.rate);
  resumeContext();
  const n = chans[0].length;
  const buf = ctx.createBuffer(chans.length, Math.max(1, n), rate);
  for (let k = 0; k < chans.length; k++) buf.copyToChannel(chans[k], k);
  const bs = ctx.createBufferSource();
  bs.buffer = buf;
  bs.connect(engine.master);
  bs.onended = () => { if (engine.preview && engine.preview.bs === bs) { engine.preview = null; onEnd && onEnd(); } };
  bs.start();
  engine.preview = { bs, t0: ctx.currentTime, dur: n / rate };
}
export function stopPreview() {
  const p = engine.preview;
  if (p) {
    engine.preview = null;
    try { p.bs.stop(); p.bs.disconnect(); } catch { /* ignore */ }
  }
}

// ------------------------------------------------------------ meters
const meterOut = { l: 0, r: 0, lr: 0, rr: 0 };
export function readMeters() {
  if (!engine.anaL || !(engine.playing || engine.preview)) {
    meterOut.l = meterOut.r = meterOut.lr = meterOut.rr = 0;
    return meterOut;
  }
  engine.anaL.getFloatTimeDomainData(engine.bufL);
  engine.anaR.getFloatTimeDomainData(engine.bufR);
  const calc = (b) => {
    let pk = 0, sq = 0;
    for (let i = 0; i < b.length; i++) { const v = b[i]; const a = v < 0 ? -v : v; if (a > pk) pk = a; sq += v * v; }
    return [pk, Math.sqrt(sq / b.length)];
  };
  const [lp, lr] = calc(engine.bufL);
  const [rp, rr] = calc(engine.bufR);
  meterOut.l = lp; meterOut.r = rp; meterOut.lr = lr; meterOut.rr = rr;
  return meterOut;
}

// ------------------------------------------------------------ offline mixdown
export async function renderMix(project, from, to, opts = {}) {
  const rate = opts.sampleRate || project.sampleRate;
  const nch = opts.channels || 2;
  const lenSec = (to - from) / project.sampleRate;
  const frames = Math.max(1, Math.round(lenSec * rate));
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const octx = new OAC(nch, frames, rate);
  const nodes = buildTrackNodes(octx, octx.destination, project);
  const srcs = [];
  scheduleRegion(octx, project, nodes, from, to, 0, project.sampleRate, srcs);
  const out = await octx.startRendering();
  const chans = [];
  for (let k = 0; k < nch; k++) chans.push(out.getChannelData(k).slice());
  return chans;
}

// Real-time render through MediaRecorder (OGG/WebM Opus). Resolves to Blob.
export function pickRecorderMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  const list = ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'];
  for (const m of list) if (MediaRecorder.isTypeSupported(m)) return m;
  return null;
}

export function renderRealtimeEncoded(project, from, to, mime, kbps, onProgress, cancelRef) {
  return new Promise((resolve, reject) => {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC({ sampleRate: project.sampleRate });
    const dest = ctx.createMediaStreamDestination();
    const nodes = buildTrackNodes(ctx, dest, project);
    const srcs = [];
    const rate = project.sampleRate;
    scheduleRegion(ctx, project, nodes, from, to, ctx.currentTime + 0.1, rate, srcs);
    const rec = new MediaRecorder(dest.stream, { mimeType: mime, audioBitsPerSecond: kbps * 1000 });
    const parts = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); };
    rec.onerror = (e) => { ctx.close(); reject(e.error || new Error('MediaRecorder error')); };
    rec.onstop = () => { ctx.close(); resolve(new Blob(parts, { type: mime.split(';')[0] })); };
    const durMs = ((to - from) / rate) * 1000;
    const startT = performance.now();
    rec.start(250);
    const iv = setInterval(() => {
      const el = performance.now() - startT;
      onProgress && onProgress(Math.min(1, el / (durMs + 400)));
      if (cancelRef && cancelRef.cancel) { clearInterval(iv); try { rec.stop(); } catch { /* ignore */ } reject(new Error('cancelled')); }
      if (el >= durMs + 400) { clearInterval(iv); try { rec.stop(); } catch { /* ignore */ } }
    }, 100);
  });
}

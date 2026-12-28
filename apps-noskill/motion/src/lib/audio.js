// Web Audio scheduling for preview playback and offline mixdown.
import { clipEnd, paramAt } from './project.js';
import { loadMediaAudio } from './media.js';

export function audioClips(project) {
  const solo = project.tracks.some((t) => t.solo);
  const tmap = new Map(project.tracks.map((t) => [t.id, t]));
  return project.clips.filter((c) => {
    if (c.type !== 'audio' && c.type !== 'video') return false;
    if (c.mute) return false;
    const tr = tmap.get(c.track);
    if (!tr || tr.mute) return false;
    if (solo && !tr.solo) return false;
    const m = project.media.find((x) => x.id === c.media);
    return !!(m && m.hasAudio);
  });
}

export async function ensureBuffers(project, clips) {
  const map = new Map();
  const ids = new Set(clips.map((c) => c.media));
  await Promise.all([...ids].map(async (id) => {
    const entry = project.media.find((m) => m.id === id);
    const buf = await loadMediaAudio(id, entry);
    if (buf) map.set(id, buf);
  }));
  return map;
}

function envelopeCurve(clip, s, e) {
  // gain samples over timeline interval [s, e] (absolute timeline seconds)
  const hasKf = clip.kf.volume && clip.kf.volume.length;
  const base = clip.p.volume;
  if (!hasKf && !clip.fadeIn && !clip.fadeOut) return { value: base };
  const dur = e - s;
  const n = Math.max(2, Math.ceil(dur * 60) + 1);
  const arr = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = s + (dur * i) / (n - 1);
    const local = t - clip.start;
    let g = hasKf ? paramAt(clip, 'volume', local) : base;
    if (clip.fadeIn > 0 && local < clip.fadeIn) g *= Math.max(0, local / clip.fadeIn);
    const rem = clip.dur - local;
    if (clip.fadeOut > 0 && rem < clip.fadeOut) g *= Math.max(0, rem / clip.fadeOut);
    arr[i] = Math.max(0, g);
  }
  return { curve: arr, dur };
}

// Schedule all clips overlapping [startT, endT) so that timeline time startT plays at ctx time `when`.
export function scheduleClips(ctx, dest, project, clips, buffers, startT, endT, when) {
  const nodes = [];
  for (const clip of clips) {
    const buf = buffers.get(clip.media);
    if (!buf) continue;
    const ce = clipEnd(clip);
    const s = Math.max(clip.start, startT), e = Math.min(ce, endT);
    if (e - s < 0.002) continue;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = clip.speed || 1;
    const g = ctx.createGain();
    const env = envelopeCurve(clip, s, e);
    const at = when + (s - startT);
    if (env.curve) {
      g.gain.setValueAtTime(env.curve[0], Math.max(0, at - 0.001));
      try { g.gain.setValueCurveAtTime(env.curve, at, env.dur); } catch (err) { g.gain.value = clip.p.volume; }
    } else g.gain.value = env.value;
    src.connect(g);
    g.connect(dest);
    const offset = clip.in + (s - clip.start) * (clip.speed || 1);
    const srcDur = (e - s) * (clip.speed || 1);
    if (offset >= buf.duration) continue;
    src.start(at, Math.max(0, offset), Math.min(srcDur, buf.duration - offset));
    nodes.push(src);
  }
  return nodes;
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.nodes = [];
    this.playing = false;
    this.ctxStart = 0;
    this.timeStart = 0;
    this.available = !!(window.AudioContext || window.webkitAudioContext);
    this.level = 0;
    this.masterVol = 1;
  }

  ensureCtx() {
    if (!this.ctx && this.available) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -6;
      this.limiter.knee.value = 3;
      this.limiter.ratio.value = 14;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.1;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.master.connect(this.limiter);
      this.limiter.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.meterBuf = new Float32Array(this.analyser.fftSize);
    }
    return this.ctx;
  }

  setVolume(v) {
    this.masterVol = v;
    if (this.master) this.master.gain.value = v;
  }

  getLevel() {
    if (!this.analyser || !this.playing) return 0;
    this.analyser.getFloatTimeDomainData(this.meterBuf);
    let s = 0;
    for (let i = 0; i < this.meterBuf.length; i++) s += this.meterBuf[i] * this.meterBuf[i];
    return Math.sqrt(s / this.meterBuf.length);
  }

  async start(project, t, extraDest = null) {
    this.stop();
    const ctx = this.ensureCtx();
    const clips = audioClips(project);
    const token = (this.token = {});
    const buffers = await ensureBuffers(project, clips);
    if (token !== this.token) return false;
    if (ctx) {
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
      this.master.gain.value = this.masterVol;
      const when = ctx.currentTime + 0.06;
      const end = Math.max(...project.clips.map(clipEnd), t + 1);
      this.nodes = scheduleClips(ctx, this.master, project, clips, buffers, t, end, when);
      if (extraDest) {
        const more = scheduleClips(ctx, extraDest, project, clips, buffers, t, end, when);
        this.nodes.push(...more);
      }
      this.ctxStart = when;
      this.timeStart = t;
    }
    this.playing = true;
    return true;
  }

  // current timeline time according to audio clock (null if no audio context)
  clock() {
    if (!this.ctx || !this.playing) return null;
    return this.timeStart + (this.ctx.currentTime - this.ctxStart);
  }

  stop() {
    this.token = null;
    for (const n of this.nodes) { try { n.stop(); n.disconnect(); } catch (e) { /* ignore */ } }
    this.nodes = [];
    this.playing = false;
  }

  async audition(buffer) {
    const ctx = this.ensureCtx();
    if (!ctx) return null;
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    this.stopAudition();
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.connect(this.master);
    s.start();
    this.auditionNode = s;
    return s;
  }

  stopAudition() {
    if (this.auditionNode) { try { this.auditionNode.stop(); } catch (e) { /* ignore */ } this.auditionNode = null; }
  }
}

export async function mixdown(project, startT, endT, sampleRate = 48000) {
  const clips = audioClips(project);
  if (!clips.length) return null;
  const buffers = await ensureBuffers(project, clips);
  const len = Math.max(1, Math.ceil((endT - startT) * sampleRate));
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new OAC(2, len, sampleRate);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6; limiter.knee.value = 3; limiter.ratio.value = 14; limiter.attack.value = 0.003; limiter.release.value = 0.1;
  limiter.connect(ctx.destination);
  scheduleClips(ctx, limiter, project, clips, buffers, startT, endT, 0);
  return ctx.startRendering();
}

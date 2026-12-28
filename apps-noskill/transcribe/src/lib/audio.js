// Audio helpers: decoding to 16 kHz mono PCM, peaks for the waveform, microphone recording.

export const SR = 16000;

export function hasWebAudio() {
  return typeof (window.OfflineAudioContext || window.webkitOfflineAudioContext) === 'function';
}

/** Decode any audio/video blob to 16 kHz mono Float32Array. Throws a friendly Error on failure. */
export async function decodeToPcm(blob) {
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Ctx) throw new Error('This browser has no Web Audio API, so audio cannot be decoded.');
  const buf = await blob.arrayBuffer();
  let ab;
  try {
    const ctx = new Ctx(1, SR, SR);
    ab = await new Promise((res, rej) => {
      const p = ctx.decodeAudioData(buf, res, rej);
      if (p && p.catch) p.catch(rej);
    });
  } catch (e) {
    throw new Error(
      'Could not decode this file as audio (' + (e && e.message ? e.message : 'unsupported format') +
        '). Try WAV, MP3, M4A, OGG, FLAC, WebM or MP4 with an audio track.'
    );
  }
  const ch = ab.numberOfChannels;
  const n = ab.length;
  if (ch === 1) return ab.getChannelData(0).slice();
  const out = new Float32Array(n);
  for (let c = 0; c < ch; c++) {
    const d = ab.getChannelData(c);
    for (let i = 0; i < n; i++) out[i] += d[i] / ch;
  }
  return out;
}

/** Min/max peaks at a fixed resolution (peaks per second). */
export function computePeaks(pcm, perSec = 100) {
  const step = Math.max(1, Math.floor(SR / perSec));
  const n = Math.ceil(pcm.length / step);
  const mins = new Float32Array(n);
  const maxs = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    let mn = 1, mx = -1;
    const a = k * step, b = Math.min(pcm.length, a + step);
    for (let i = a; i < b; i++) {
      const v = pcm[i];
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    mins[k] = mn > mx ? 0 : mn;
    maxs[k] = mx < mn ? 0 : mx;
  }
  return { mins, maxs, perSec: SR / step };
}

/** Linear resample (used only for the live draft while recording). */
export function resampleLinear(input, from, to) {
  if (from === to) return input;
  const ratio = from / to;
  const n = Math.floor(input.length / ratio);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i * ratio;
    const i0 = Math.floor(x);
    const f = x - i0;
    out[i] = input[i0] * (1 - f) + (input[i0 + 1] ?? input[i0]) * f;
  }
  return out;
}

export function micSupport() {
  if (!window.isSecureContext && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    return {
      ok: false,
      reason:
        'Microphone recording needs a secure context. This page is served over plain http from ' +
        location.host + ', so the browser hides the microphone. Open it via https:// or http://localhost — or drop an audio/video file instead.',
    };
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return { ok: false, reason: 'This browser does not expose a microphone API (getUserMedia). Drop an audio/video file instead.' };
  }
  if (typeof MediaRecorder === 'undefined') {
    return { ok: false, reason: 'This browser has no MediaRecorder, so recording is unavailable. Drop an audio/video file instead.' };
  }
  return { ok: true };
}

/**
 * Microphone recorder. Collects PCM (for live drafts + level meter) and a compressed blob (for playback).
 * Usage: const r = await Recorder.start(); ... const { blob } = await r.stop();
 */
export class Recorder {
  static async start() {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    const r = new Recorder(stream);
    await r.init();
    return r;
  }

  constructor(stream) {
    this.stream = stream;
    this.chunks = [];
    this.pcmChunks = [];
    this.pcmLen = 0;
    this.startedAt = 0;
    this.level = 0;
  }

  async init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => {});
    this.sampleRate = this.ctx.sampleRate;
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    src.connect(this.analyser);
    this.proc = this.ctx.createScriptProcessor(4096, 1, 1);
    this.proc.onaudioprocess = (e) => {
      const d = e.inputBuffer.getChannelData(0);
      const copy = new Float32Array(d);
      this.pcmChunks.push(copy);
      this.pcmLen += copy.length;
      let s = 0;
      for (let i = 0; i < d.length; i += 8) s += d[i] * d[i];
      this.level = Math.sqrt(s / (d.length / 8));
    };
    const mute = this.ctx.createGain();
    mute.gain.value = 0;
    src.connect(this.proc);
    this.proc.connect(mute);
    mute.connect(this.ctx.destination);
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    const mimeType = types.find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
    this.rec = new MediaRecorder(this.stream, mimeType ? { mimeType } : undefined);
    this.rec.ondataavailable = (e) => e.data && e.data.size && this.chunks.push(e.data);
    this.rec.start(1000);
    this.startedAt = performance.now();
  }

  get seconds() {
    return this.pcmLen / this.sampleRate;
  }

  /** The last `maxS` seconds from `fromS` as 16 kHz mono PCM. */
  window16k(fromS, maxS = 25) {
    const total = this.pcmLen;
    const from = Math.max(Math.floor(fromS * this.sampleRate), total - Math.floor(maxS * this.sampleRate));
    const out = new Float32Array(total - from);
    let pos = 0, skip = from;
    for (const c of this.pcmChunks) {
      if (skip >= c.length) { skip -= c.length; continue; }
      const part = skip ? c.subarray(skip) : c;
      out.set(part, pos);
      pos += part.length;
      skip = 0;
    }
    return resampleLinear(out, this.sampleRate, SR);
  }

  waveform(arr) {
    this.analyser.getByteTimeDomainData(arr);
  }

  stop() {
    return new Promise((resolve) => {
      const finish = () => {
        this.stream.getTracks().forEach((t) => t.stop());
        try { this.proc.disconnect(); } catch {}
        this.ctx.close().catch(() => {});
        const type = this.rec.mimeType || 'audio/webm';
        resolve({ blob: new Blob(this.chunks, { type }), seconds: this.seconds });
      };
      if (this.rec.state === 'inactive') return finish();
      this.rec.onstop = finish;
      this.rec.stop();
    });
  }

  cancel() {
    try { this.rec.state !== 'inactive' && this.rec.stop(); } catch {}
    this.stream.getTracks().forEach((t) => t.stop());
    try { this.proc.disconnect(); } catch {}
    this.ctx.close().catch(() => {});
  }
}

export function pcmToWav(pcm, sr = SR) {
  const buf = new ArrayBuffer(44 + pcm.length * 2);
  const v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

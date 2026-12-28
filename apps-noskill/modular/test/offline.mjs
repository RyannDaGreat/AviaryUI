// Offline renderer for DSP tests:  import { renderPatch, stats, writeWav } from './offline.mjs'
// patch = { modules:[{id,type,params}], cables:[{from:['vco1','out'],to:['out1','l']}] }
import { Engine } from '../src/dsp/engine.js';
import fs from 'node:fs';

export function renderPatch(patch, seconds = 2, sr = 48000, opts = {}) {
  const msgs = [];
  const eng = new Engine(sr, (m) => msgs.push(m));
  eng.handle({ t: 'sync', modules: patch.modules, cables: patch.cables || [] });
  if (opts.before) opts.before(eng);
  const n = Math.ceil((seconds * sr) / 1024) * 1024;
  const L = new Float32Array(n), R = new Float32Array(n);
  const chunk = 128 * 8;
  const l = new Float32Array(chunk), r = new Float32Array(chunk);
  for (let o = 0; o < n; o += chunk) {
    if (opts.each) opts.each(eng, o / sr);
    eng.render(l, r, chunk);
    L.set(l, o); R.set(r, o);
  }
  return { L, R, sr, msgs, eng };
}

export function stats(x, sr = 48000) {
  let pk = 0, sum = 0, nan = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    if (v !== v) { nan++; continue; }
    const a = Math.abs(v);
    if (a > pk) pk = a;
    sum += v * v;
  }
  const rms = Math.sqrt(sum / x.length);
  return { peak: pk, rms, rmsDb: 20 * Math.log10(rms + 1e-12), peakDb: 20 * Math.log10(pk + 1e-12), nan };
}

// simple magnitude spectrum (naive DFT on a power-of-two window with Hann) -> array of dB, bin = sr/N
export function spectrum(x, start = 0, N = 4096) {
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) re[i] = (x[start + i] || 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  // iterative FFT
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= N; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < N; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi;
        const vi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr;
        re[i + k] = ur + vr; im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
      }
    }
  }
  const out = new Float64Array(N / 2);
  for (let i = 0; i < N / 2; i++) out[i] = 20 * Math.log10(Math.hypot(re[i], im[i]) / N + 1e-12);
  return out;
}

export function writeWav(path, L, R, sr = 48000) {
  const n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4);
  }
  fs.writeFileSync(path, buf);
}

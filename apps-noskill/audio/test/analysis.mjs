// Analysis helpers shared by demos.test.mjs and dump-demo.mjs
import { createFFT, hann } from '../src/lib/dsp/fft.js';

export function mixdown(spec, sr, { honorMute = true } = {}) {
  let dur = 0;
  for (const t of spec.tracks) for (const c of t.clips) dur = Math.max(dur, c.start + c.channels[0].length / sr);
  const n = Math.ceil(dur * sr);
  const L = new Float32Array(n), R = new Float32Array(n);
  const anySolo = spec.tracks.some((t) => t.solo);
  for (const t of spec.tracks) {
    if (honorMute && (t.mute || (anySolo && !t.solo))) continue;
    const tg = Math.pow(10, (t.gainDb || 0) / 20);
    const th = ((t.pan || 0) + 1) * Math.PI / 4;
    const pl = Math.cos(th) * Math.SQRT2, pr = Math.sin(th) * Math.SQRT2; // 0 dB centre
    for (const c of t.clips) {
      const off = Math.round(c.start * sr);
      const len = c.channels[0].length;
      const g = (c.gain ?? 1) * tg;
      const fi = (c.fadeIn || 0) * sr, fo = (c.fadeOut || 0) * sr;
      const env = c.env;
      let ep = 0;
      for (let i = 0; i < len && off + i < n; i++) {
        let e = g;
        if (fi && i < fi) e *= i / fi;
        if (fo && len - i < fo) e *= (len - i) / fo;
        if (env && env.length) {
          const tt = i / sr;
          while (ep + 1 < env.length && env[ep + 1].t < tt) ep++;
          let v;
          if (tt <= env[0].t) v = env[0].g;
          else if (ep + 1 >= env.length) v = env[env.length - 1].g;
          else { const a = env[ep], b = env[ep + 1]; v = a.g + (b.g - a.g) * (tt - a.t) / (b.t - a.t || 1e-9); }
          e *= v;
        }
        const l = c.channels[0][i], r = c.channels.length > 1 ? c.channels[1][i] : l;
        if (c.channels.length > 1) { L[off + i] += l * e * (pl > 1 ? 1 : pl) ; R[off + i] += r * e * (pr > 1 ? 1 : pr); }
        else { L[off + i] += l * e * pl * 0.7071; R[off + i] += l * e * pr * 0.7071; }
      }
    }
  }
  return [L, R];
}

export const peak = (a) => { let p = 0; for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > p) p = v; } return p; };
export const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));
export function rms(a, from = 0, to = a.length) {
  from = Math.max(0, Math.round(from)); to = Math.min(a.length, Math.round(to));
  let s = 0; for (let i = from; i < to; i++) s += a[i] * a[i];
  return Math.sqrt(s / Math.max(1, to - from));
}

/** Magnitude spectrum (averaged Hann-windowed frames) of x[from..to). Returns {mag (linear), binHz} */
export function avgSpectrum(x, sr, from, to, size = 16384) {
  const fft = createFFT(size);
  const w = hann(size);
  const mag = new Float64Array(size / 2);
  let frames = 0;
  from = Math.round(from); to = Math.round(to);
  if (to - from < size) to = from + size;
  for (let p = from; p + size <= Math.min(to, x.length); p += size / 2) {
    const re = new Float32Array(size), im = new Float32Array(size);
    for (let i = 0; i < size; i++) re[i] = x[p + i] * w[i];
    fft.forward(re, im);
    for (let k = 0; k < size / 2; k++) mag[k] += Math.hypot(re[k], im[k]);
    frames++;
  }
  for (let k = 0; k < mag.length; k++) mag[k] /= Math.max(1, frames) * size / 4;
  return { mag, binHz: sr / size };
}

export function bandLevel(sp, f0, f1) {
  let s = 0;
  for (let k = Math.floor(f0 / sp.binHz); k <= Math.ceil(f1 / sp.binHz) && k < sp.mag.length; k++) s = Math.max(s, sp.mag[k]);
  return s;
}

export function centroid(x, sr, from, to, size = 2048) {
  const sp = avgSpectrum(x, sr, from, to, size);
  let a = 0, b = 0;
  for (let k = 1; k < sp.mag.length; k++) { a += k * sp.binHz * sp.mag[k]; b += sp.mag[k]; }
  return b ? a / b : 0;
}

export function powerCentroid(x, sr, from, to, size = 4096) {
  const sp = avgSpectrum(x, sr, from, to, size);
  let a = 0, b = 0;
  for (let k = 1; k < sp.mag.length; k++) { const p = sp.mag[k] ** 2; a += k * sp.binHz * p; b += p; }
  return b ? a / b : 0;
}

/** ASCII spectrogram: rows = log-frequency bands, columns = time slices */
export function asciiSpectrogram(x, sr, { cols = 100, rows = 16, fmin = 60, fmax = 12000, size = 2048 } = {}) {
  const fft = createFFT(size), w = hann(size);
  const hop = Math.max(1, Math.floor((x.length - size) / cols));
  const chars = ' .:-=+*#%@';
  const grid = [];
  let maxv = 1e-9;
  for (let c = 0; c < cols; c++) {
    const re = new Float32Array(size), im = new Float32Array(size);
    const p = c * hop;
    for (let i = 0; i < size && p + i < x.length; i++) re[i] = x[p + i] * w[i];
    fft.forward(re, im);
    const col = new Float64Array(rows);
    for (let r = 0; r < rows; r++) {
      const f0 = fmin * Math.pow(fmax / fmin, r / rows), f1 = fmin * Math.pow(fmax / fmin, (r + 1) / rows);
      let s = 0;
      for (let k = Math.max(1, Math.floor(f0 * size / sr)); k <= Math.max(1, Math.floor(f1 * size / sr)); k++) s = Math.max(s, Math.hypot(re[k], im[k]));
      col[r] = s; if (s > maxv) maxv = s;
    }
    grid.push(col);
  }
  const lines = [];
  for (let r = rows - 1; r >= 0; r--) {
    let line = ((fmin * Math.pow(fmax / fmin, r / rows)) | 0).toString().padStart(6) + ' |';
    for (let c = 0; c < cols; c++) {
      const d = 20 * Math.log10(grid[c][r] / maxv + 1e-6); // 0..-120
      const v = Math.max(0, Math.min(1, (d + 70) / 70));
      line += chars[Math.min(chars.length - 1, Math.floor(v * chars.length))];
    }
    lines.push(line);
  }
  return lines.join('\n');
}

/** Short-time RMS envelope in dB, one value per `step` seconds */
export function envelopeDb(x, sr, step = 0.25) {
  const out = [];
  const n = Math.round(step * sr);
  for (let p = 0; p < x.length; p += n) out.push(db(rms(x, p, p + n)));
  return out;
}

export function writeWav(path, chans, sr, fs) {
  const n = chans[0].length, nc = chans.length;
  const b = Buffer.alloc(44 + n * nc * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * nc * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(nc, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * nc * 2, 28); b.writeUInt16LE(nc * 2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * nc * 2, 40);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) { const v = Math.max(-1, Math.min(1, chans[c][i])); b.writeInt16LE(Math.round(v * 32767), o); o += 2; }
  fs.writeFileSync(path, b);
}

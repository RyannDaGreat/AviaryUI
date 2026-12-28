// Lazy STFT spectrogram with a per-source frame cache and a colour palette.
import { createFFT, hann } from './dsp/fft.js';

const N = 2048;
const BINS = N / 2;
const fft = createFFT(N);
const win = hann(N);
let winSum = 0;
for (let i = 0; i < N; i++) winSum += win[i];
const re = new Float32Array(N);
const im = new Float32Array(N);

const caches = new Map(); // key -> Map(frame -> Uint8Array)
let cacheBytes = 0;

function frameKey(src, hop) {
  return src.id + ':' + src.rev + ':' + hop + ':' + (src.live ? src.length : 0);
}

export function getFrame(src, hop, fi) {
  const key = frameKey(src, hop);
  let m = caches.get(key);
  if (!m) {
    if (cacheBytes > 48e6) { caches.clear(); cacheBytes = 0; }
    m = new Map();
    caches.set(key, m);
  }
  let f = m.get(fi);
  if (f) return f;
  const centre = fi * hop;
  const start = centre - N / 2;
  const chs = src.ch;
  const inv = 1 / chs.length;
  for (let i = 0; i < N; i++) {
    const p = start + i;
    let v = 0;
    if (p >= 0 && p < src.length) for (let c = 0; c < chs.length; c++) v += chs[c][p];
    re[i] = v * inv * win[i];
    im[i] = 0;
  }
  fft.forward(re, im);
  f = new Uint8Array(BINS);
  const norm = 2 / winSum;
  for (let k = 0; k < BINS; k++) {
    const mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]) * norm;
    const db = 20 * Math.log10(mag + 1e-9);
    const q = (db + 120) * 2;
    f[k] = q < 0 ? 0 : q > 255 ? 255 : q;
  }
  m.set(fi, f);
  cacheBytes += BINS + 64;
  return f;
}

// "Glacier" palette: night blue -> violet -> magenta -> amber -> ice white
const STOPS = [
  [0.0, 4, 8, 22],
  [0.18, 14, 30, 92],
  [0.38, 70, 36, 140],
  [0.58, 178, 52, 140],
  [0.78, 255, 140, 60],
  [0.92, 255, 224, 150],
  [1.0, 255, 255, 245],
];
export const PALETTE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  const t = i / 255;
  let k = 0;
  while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
  const a = STOPS[k], b = STOPS[k + 1];
  const u = (t - a[0]) / (b[0] - a[0]);
  const r = Math.round(a[1] + (b[1] - a[1]) * u);
  const g = Math.round(a[2] + (b[2] - a[2]) * u);
  const bl = Math.round(a[3] + (b[3] - a[3]) * u);
  PALETTE[i] = (255 << 24) | (bl << 16) | (g << 8) | r; // little-endian RGBA
}

const mel = (f) => 2595 * Math.log10(1 + f / 700);
const imel = (m) => 700 * (Math.pow(10, m / 2595) - 1);

const tableCache = new Map();
function rowTable(h, scale, maxF, sr) {
  const key = h + '|' + scale + '|' + maxF + '|' + sr;
  let t = tableCache.get(key);
  if (t) return t;
  const binHz = sr / N;
  const b0 = new Float32Array(h), b1 = new Float32Array(h);
  const fMin = 30;
  const f = (r) => {
    // r: 0 (bottom) .. 1 (top)
    if (scale === 'linear') return r * maxF;
    if (scale === 'log') return fMin * Math.pow(maxF / fMin, r);
    return imel(mel(maxF) * r);
  };
  for (let y = 0; y < h; y++) {
    const rTop = 1 - y / h, rBot = 1 - (y + 1) / h;
    b0[y] = f(rBot) / binHz;
    b1[y] = f(rTop) / binHz;
  }
  t = { b0, b1 };
  if (tableCache.size > 20) tableCache.clear();
  tableCache.set(key, t);
  return t;
}

let tmpCanvas = null;

// Draw spectrogram of `clip` into ctx. view: { spp, x0 } (x0 = timeline sample at css x = 0)
export function drawSpectrogram(ctx, src, clip, view, pxA, pxB, yTop, h, o) {
  const w = Math.ceil(pxB - pxA);
  if (w <= 0 || h <= 0) return;
  const sr = o.sr;
  const maxF = Math.min(o.maxFreq || 20000, sr / 2);
  const tbl = rowTable(h, o.scale, maxF, sr);
  const hop = Math.max(128, Math.min(1024, 1 << Math.round(Math.log2(Math.max(1, view.spp)))));
  if (!tmpCanvas) tmpCanvas = document.createElement('canvas');
  if (tmpCanvas.width < w || tmpCanvas.height < h) {
    tmpCanvas.width = Math.max(tmpCanvas.width, w);
    tmpCanvas.height = Math.max(tmpCanvas.height, h);
  }
  const tctx = tmpCanvas.getContext('2d');
  const img = tctx.createImageData(w, h);
  const px = new Uint32Array(img.data.buffer);
  const range = Math.max(10, o.range || 80);
  const maxDb = o.maxDb ?? 0;
  // db -> q (0.5 dB steps over -120)
  const qHi = (maxDb + 120) * 2;
  const qSpan = range * 2;
  const lut = new Uint8Array(256);
  for (let q = 0; q < 256; q++) {
    const u = (q - (qHi - qSpan)) / qSpan;
    lut[q] = Math.max(0, Math.min(255, Math.round(u * 255)));
  }
  const bMax = BINS - 1;
  for (let x = 0; x < w; x++) {
    const tl = view.x0 + (pxA + x + 0.5) * view.spp; // timeline sample
    const srcPos = clip.off + (tl - clip.start);
    const fi = Math.max(0, Math.round(srcPos / hop));
    const fr = getFrame(src, hop, fi);
    for (let y = 0; y < h; y++) {
      const lo = tbl.b0[y], hi = tbl.b1[y];
      let q;
      if (hi - lo < 1) {
        const c = Math.min(bMax, Math.max(0, (lo + hi) / 2 - 0.5));
        const i0 = Math.floor(c), fr0 = c - i0;
        q = fr[i0] * (1 - fr0) + fr[Math.min(bMax, i0 + 1)] * fr0;
      } else {
        const i0 = Math.max(0, Math.floor(lo)), i1 = Math.min(bMax, Math.ceil(hi) - 1);
        q = 0;
        for (let k = i0; k <= i1; k++) if (fr[k] > q) q = fr[k];
      }
      px[y * w + x] = PALETTE[lut[q | 0]];
    }
  }
  tctx.putImageData(img, 0, 0);
  ctx.drawImage(tmpCanvas, 0, 0, w, h, pxA, yTop, w, h);
}

export function freqAtRow(yFrac, scale, maxF) {
  // yFrac: 0 top .. 1 bottom
  const r = 1 - yFrac;
  if (scale === 'linear') return r * maxF;
  if (scale === 'log') return 30 * Math.pow(maxF / 30, r);
  return imel(mel(maxF) * r);
}

export function freqToFrac(f, scale, maxF) {
  // 0 bottom .. 1 top
  if (scale === 'linear') return f / maxF;
  if (scale === 'log') return Math.log(f / 30) / Math.log(maxF / 30);
  return mel(f) / mel(maxF);
}

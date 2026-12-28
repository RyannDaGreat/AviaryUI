// Min/max/RMS pyramids for fast waveform drawing at any zoom.
const BASE = 32;
const FACTOR = 4;

function buildChannel(data, length) {
  const levels = [];
  let n = Math.ceil(length / BASE);
  let min = new Float32Array(n), max = new Float32Array(n), rms = new Float32Array(n);
  for (let b = 0; b < n; b++) {
    const s = b * BASE, e = Math.min(length, s + BASE);
    let mn = Infinity, mx = -Infinity, sq = 0;
    for (let i = s; i < e; i++) {
      const v = data[i];
      if (v < mn) mn = v;
      if (v > mx) mx = v;
      sq += v * v;
    }
    min[b] = mn; max[b] = mx; rms[b] = Math.sqrt(sq / (e - s));
  }
  levels.push({ block: BASE, min, max, rms });
  while (n > 8) {
    const prev = levels[levels.length - 1];
    const m = Math.ceil(n / FACTOR);
    const mn = new Float32Array(m), mx = new Float32Array(m), rr = new Float32Array(m);
    for (let b = 0; b < m; b++) {
      const s = b * FACTOR, e = Math.min(n, s + FACTOR);
      let a = Infinity, z = -Infinity, sq = 0;
      for (let i = s; i < e; i++) {
        if (prev.min[i] < a) a = prev.min[i];
        if (prev.max[i] > z) z = prev.max[i];
        sq += prev.rms[i] * prev.rms[i];
      }
      mn[b] = a; mx[b] = z; rr[b] = Math.sqrt(sq / (e - s));
    }
    levels.push({ block: prev.block * FACTOR, min: mn, max: mx, rms: rr });
    n = m;
  }
  return levels;
}

export function getPyramid(src, c) {
  if (!src.pyr) src.pyr = [];
  let p = src.pyr[c];
  if (!p) p = src.pyr[c] = buildChannel(src.ch[c], src.length);
  return p;
}

export function invalidatePeaks(src) {
  src.pyr = null;
  src.rev++;
}

export const stat = { min: 0, max: 0, rms: 0 };

// Fill `stat` with min/max/rms of channel c over [a, b) (source sample indices).
export function columnStats(src, c, a, b) {
  const data = src.ch[c];
  a = Math.max(0, Math.floor(a));
  b = Math.min(src.length, Math.max(a + 1, Math.ceil(b)));
  if (b <= a) { stat.min = stat.max = stat.rms = 0; return stat; }
  const span = b - a;
  if (span <= BASE * 2 || src.live) {
    let mn = Infinity, mx = -Infinity, sq = 0;
    const step = span > 4096 ? Math.floor(span / 2048) : 1; // live sources: subsample long spans
    let cnt = 0;
    for (let i = a; i < b; i += step) {
      const v = data[i];
      if (v < mn) mn = v;
      if (v > mx) mx = v;
      sq += v * v; cnt++;
    }
    stat.min = mn; stat.max = mx; stat.rms = Math.sqrt(sq / cnt);
    return stat;
  }
  const pyr = getPyramid(src, c);
  let li = 0;
  while (li + 1 < pyr.length && pyr[li + 1].block * 2 <= span) li++;
  const L = pyr[li];
  const b0 = Math.floor(a / L.block), b1 = Math.min(L.min.length, Math.ceil(b / L.block));
  let mn = Infinity, mx = -Infinity, sq = 0;
  for (let i = b0; i < b1; i++) {
    if (L.min[i] < mn) mn = L.min[i];
    if (L.max[i] > mx) mx = L.max[i];
    sq += L.rms[i] * L.rms[i];
  }
  stat.min = mn; stat.max = mx; stat.rms = Math.sqrt(sq / Math.max(1, b1 - b0));
  return stat;
}

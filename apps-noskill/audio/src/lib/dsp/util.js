// Shared helpers for the DSP library: dB conversions, level measurement,
// and sample-rate / speed conversion (linear, cubic, windowed-sinc).
//
// Resampler convention: `ratio` is the input step per output sample.
//   out[i] = in(i * ratio)      -> output length = round(n / ratio)
// ratio > 1 plays faster (shorter, higher pitch), ratio < 1 slower.

export const dbToLin = (db) => Math.pow(10, db / 20);
export const linToDb = (lin) => 20 * Math.log10(Math.max(Math.abs(lin), 1e-12));

export function peakOf(chans) {
  let pk = 0;
  for (let c = 0; c < chans.length; c++) {
    const x = chans[c];
    for (let i = 0; i < x.length; i++) {
      const a = x[i] < 0 ? -x[i] : x[i];
      if (a > pk) pk = a;
    }
  }
  return pk;
}

// RMS over all channels and samples.
export function rmsOf(chans) {
  let s = 0, cnt = 0;
  for (let c = 0; c < chans.length; c++) {
    const x = chans[c];
    for (let i = 0; i < x.length; i++) s += x[i] * x[i];
    cnt += x.length;
  }
  return cnt ? Math.sqrt(s / cnt) : 0;
}

export function copyChans(chans) {
  return chans.map((c) => new Float32Array(c));
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Stereo-linked per-sample peak envelope: max over channels of |x|.
export function maxAbs(chans) {
  const n = chans[0].length;
  const out = new Float32Array(n);
  for (let c = 0; c < chans.length; c++) {
    const x = chans[c];
    for (let i = 0; i < n; i++) {
      const a = x[i] < 0 ? -x[i] : x[i];
      if (a > out[i]) out[i] = a;
    }
  }
  return out;
}

export function resampleLinear(x, ratio) {
  const n = x.length;
  const outLen = Math.max(0, Math.round(n / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const j = pos | 0;
    const f = pos - j;
    const a = j < n ? x[j] : 0;
    const b = j + 1 < n ? x[j + 1] : 0;
    out[i] = a + (b - a) * f;
  }
  return out;
}

// Catmull-Rom cubic interpolation. No anti-alias filtering (use resampleSinc
// when ratio > 1 and quality matters).
export function resampleCubic(x, ratio) {
  const n = x.length;
  const outLen = Math.max(0, Math.round(n / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const j = pos | 0;
    const f = pos - j;
    const y0 = j > 0 ? x[j - 1] : 0;
    const y1 = j < n ? x[j] : 0;
    const y2 = j + 1 < n ? x[j + 1] : 0;
    const y3 = j + 2 < n ? x[j + 2] : 0;
    out[i] = y1 + 0.5 * f * (y2 - y0 + f * (2 * y0 - 5 * y1 + 4 * y2 - y3 + f * (3 * (y1 - y2) + y3 - y0)));
  }
  return out;
}

// ---- windowed sinc (Kaiser) ------------------------------------------------
const SINC_Z = 10;       // zero crossings on each side
const SINC_OS = 256;     // table entries per zero-crossing unit
let sincTable = null;

function besselI0(x) {
  let sum = 1, term = 1;
  const q = (x * x) / 4;
  for (let k = 1; k < 60; k++) {
    term *= q / (k * k);
    sum += term;
    if (term < 1e-14 * sum) break;
  }
  return sum;
}

function getSincTable() {
  if (sincTable) return sincTable;
  const beta = 9;
  const size = SINC_Z * SINC_OS + 2;
  const t = new Float32Array(size);
  const i0b = besselI0(beta);
  for (let i = 0; i < size; i++) {
    const x = i / SINC_OS;
    const s = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    const r = x / SINC_Z;
    const w = r >= 1 ? 0 : besselI0(beta * Math.sqrt(1 - r * r)) / i0b;
    t[i] = s * w;
  }
  sincTable = t;
  return t;
}

// High quality resampler: windowed sinc, low-pass at the output Nyquist when
// ratio > 1 (so speeding up does not alias).
export function resampleSinc(x, ratio, progress) {
  const n = x.length;
  const outLen = Math.max(0, Math.round(n / ratio));
  const out = new Float32Array(outLen);
  if (!outLen) return out;
  if (Math.abs(ratio - 1) < 1e-12) { out.set(x.subarray(0, outLen)); return out; }
  const T = getSincTable();
  const cut = ratio > 1 ? 0.97 / ratio : 1;
  const K = Math.ceil(SINC_Z / cut);
  const maxIdx = SINC_Z * SINC_OS;
  const os = SINC_OS * cut;
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const j0 = Math.floor(pos);
    let lo = j0 - K + 1, hi = j0 + K;
    let acc = 0;
    if (lo >= 0 && hi < n) {
      for (let j = lo; j <= hi; j++) {
        let ax = (pos - j) * os;
        if (ax < 0) ax = -ax;
        const idx = ax | 0;
        if (idx >= maxIdx) continue;
        const w = T[idx] + (ax - idx) * (T[idx + 1] - T[idx]);
        acc += x[j] * w;
      }
    } else {
      if (lo < 0) lo = 0;
      if (hi >= n) hi = n - 1;
      for (let j = lo; j <= hi; j++) {
        let ax = (pos - j) * os;
        if (ax < 0) ax = -ax;
        const idx = ax | 0;
        if (idx >= maxIdx) continue;
        const w = T[idx] + (ax - idx) * (T[idx + 1] - T[idx]);
        acc += x[j] * w;
      }
    }
    out[i] = acc * cut;
    if (progress && (i & 0xfffff) === 0) progress(i / outLen);
  }
  return out;
}

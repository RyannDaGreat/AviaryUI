// 10-band graphic EQ built from cascaded RBJ biquads.
// Band 0 = low shelf, bands 1..8 = peaking, band 9 = high shelf.

export const EQ_FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const PEAK_Q = 1.41; // about one octave bandwidth

function bandCoefs(index, gainDb, sr) {
  const nyq = sr / 2;
  const f = Math.min(EQ_FREQS[index], nyq * 0.95);
  const A = Math.pow(10, gainDb / 40);
  const w0 = (2 * Math.PI * f) / sr;
  const cs = Math.cos(w0), sn = Math.sin(w0);
  let b0, b1, b2, a0, a1, a2;
  if (index === 0 || index === EQ_FREQS.length - 1) {
    // shelf, slope S = 1
    const alpha = (sn / 2) * Math.SQRT2;
    const tsa = 2 * Math.sqrt(A) * alpha;
    if (index === 0) {
      b0 = A * ((A + 1) - (A - 1) * cs + tsa);
      b1 = 2 * A * ((A - 1) - (A + 1) * cs);
      b2 = A * ((A + 1) - (A - 1) * cs - tsa);
      a0 = (A + 1) + (A - 1) * cs + tsa;
      a1 = -2 * ((A - 1) + (A + 1) * cs);
      a2 = (A + 1) + (A - 1) * cs - tsa;
    } else {
      b0 = A * ((A + 1) + (A - 1) * cs + tsa);
      b1 = -2 * A * ((A - 1) + (A + 1) * cs);
      b2 = A * ((A + 1) + (A - 1) * cs - tsa);
      a0 = (A + 1) - (A - 1) * cs + tsa;
      a1 = 2 * ((A - 1) - (A + 1) * cs);
      a2 = (A + 1) - (A - 1) * cs - tsa;
    }
  } else {
    const alpha = sn / (2 * PEAK_Q);
    b0 = 1 + alpha * A;
    b1 = -2 * cs;
    b2 = 1 - alpha * A;
    a0 = 1 + alpha / A;
    a1 = -2 * cs;
    a2 = 1 - alpha / A;
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

function activeStages(bands, sr) {
  const stages = [];
  for (let i = 0; i < EQ_FREQS.length; i++) {
    const g = +bands[i] || 0;
    if (Math.abs(g) < 0.005) continue;
    stages.push(bandCoefs(i, g, sr));
  }
  return stages;
}

// Magnitude response in dB at each frequency in `freqs`.
export function eqResponse(bands, sr, freqs) {
  const stages = activeStages(bands || [], sr);
  const out = new Float32Array(freqs.length);
  for (let k = 0; k < freqs.length; k++) {
    const w = (2 * Math.PI * freqs[k]) / sr;
    const c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
    let db = 0;
    for (const [b0, b1, b2, a1, a2] of stages) {
      const nr = b0 + b1 * c1 + b2 * c2, ni = -(b1 * s1 + b2 * s2);
      const dr = 1 + a1 * c1 + a2 * c2, di = -(a1 * s1 + a2 * s2);
      db += 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di) + 1e-30);
    }
    out[k] = db;
  }
  return out;
}

export function eq(chans, sr, p, hooks) {
  const stages = activeStages(p.bands, sr);
  const BLOCK = 4096;
  const buf = new Float64Array(BLOCK);
  const ns = stages.length;
  const z1 = new Float64Array(ns), z2 = new Float64Array(ns);
  const outs = [];
  for (let c = 0; c < chans.length; c++) {
    const x = chans[c];
    const n = x.length;
    const y = new Float32Array(n);
    z1.fill(0); z2.fill(0);
    for (let start = 0; start < n; start += BLOCK) {
      const len = Math.min(BLOCK, n - start);
      for (let i = 0; i < len; i++) buf[i] = x[start + i];
      for (let s = 0; s < ns; s++) {
        const [b0, b1, b2, a1, a2] = stages[s];
        let s1 = z1[s], s2 = z2[s];
        for (let i = 0; i < len; i++) {
          const v = buf[i];
          const o = b0 * v + s1;
          s1 = b1 * v - a1 * o + s2;
          s2 = b2 * v - a2 * o;
          buf[i] = o;
        }
        // flush tiny states to zero so long digital silence never hits denormals
        z1[s] = Math.abs(s1) < 1e-30 ? 0 : s1;
        z2[s] = Math.abs(s2) < 1e-30 ? 0 : s2;
      }
      for (let i = 0; i < len; i++) y[start + i] = buf[i];
    }
    outs.push(y);
    if (hooks && hooks.progress) hooks.progress((c + 1) / chans.length);
  }
  return outs;
}

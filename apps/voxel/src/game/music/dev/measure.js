/**
 * Loudness and level measurements of rendered audio (BS.1770 style: K-weighting, 400 ms blocks, gating). Pure functions on Float32 arrays;
 * used by the dev harness and the checks, never by the game.
 */

/** Momentary block length and hop in seconds (BS.1770: 400 ms blocks, 75% overlap gives 100 ms). */
export const BLOCK_SECONDS = 0.4, HOP_SECONDS = 0.1;
/** Absolute gate and relative gate (LU below the mean) of integrated loudness. */
const ABSOLUTE_GATE = -70, RELATIVE_GATE = -10;
/** Constant of the loudness formula. */
const LUFS_OFFSET = -0.691;

/**
 * Pure function. K-weighting filter coefficients (shelf then high-pass) for a sample rate, as [[b0, b1, b2, a1, a2], ...] normalised by a0.
 *
 * @example kWeighting(48000)[0].length // 5
 */
export function kWeighting(fs) {
  const shelf = (() => {
    const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
    const A = 10 ** (G / 40), w0 = 2 * Math.PI * f0 / fs, alpha = Math.sin(w0) / (2 * Q), c = Math.cos(w0), s = 2 * Math.sqrt(A) * alpha;
    const a0 = (A + 1) - (A - 1) * c + s;
    return [A * ((A + 1) + (A - 1) * c + s) / a0, -2 * A * ((A - 1) + (A + 1) * c) / a0, A * ((A + 1) + (A - 1) * c - s) / a0, 2 * ((A - 1) - (A + 1) * c) / a0, ((A + 1) - (A - 1) * c - s) / a0];
  })();
  const high = (() => {
    const f0 = 38.13547087602444, Q = 0.5003270373238773, w0 = 2 * Math.PI * f0 / fs, alpha = Math.sin(w0) / (2 * Q), c = Math.cos(w0), a0 = 1 + alpha;
    return [(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, -2 * c / a0, (1 - alpha) / a0];
  })();
  return [shelf, high];
}

/** Command. Runs a biquad over a signal, returning a new array. */
function biquad(x, [b0, b1, b2, a1, a2]) {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

/**
 * Query. Loudness over time and integrated: K-weighted, momentary blocks every HOP_SECONDS.
 *
 * @param {Float32Array[]} channels - e.g. [left, right]
 * @param {number} fs - sample rate
 * @returns {{momentary: number[], integrated: number, active: number}} momentary: LUFS per hop (-Infinity for silence)
 */
export function loudness(channels, fs) {
  const filters = kWeighting(fs);
  const weighted = channels.map(ch => filters.reduce((sig, f) => biquad(sig, f), ch));
  const block = Math.round(BLOCK_SECONDS * fs), hop = Math.round(HOP_SECONDS * fs), momentary = [];
  for (let start = 0; start + block <= weighted[0].length; start += hop) {
    let sum = 0;
    for (const ch of weighted) { let s = 0; for (let i = start; i < start + block; i++) s += ch[i] * ch[i]; sum += s / block; }
    momentary.push(sum > 0 ? LUFS_OFFSET + 10 * Math.log10(sum) : -Infinity);
  }
  const energy = l => 10 ** ((l - LUFS_OFFSET) / 10);
  const above = momentary.filter(l => l > ABSOLUTE_GATE);
  const meanAbs = above.length ? 10 * Math.log10(above.reduce((s, l) => s + energy(l), 0) / above.length) + LUFS_OFFSET : -Infinity;
  const gated = above.filter(l => l > meanAbs + RELATIVE_GATE);
  const integrated = gated.length ? 10 * Math.log10(gated.reduce((s, l) => s + energy(l), 0) / gated.length) + LUFS_OFFSET : -Infinity;
  return {momentary, integrated, active: above.length * HOP_SECONDS};
}

/**
 * Pure function. Sample peak of channels in dBFS.
 *
 * @example samplePeak([Float32Array.of(0.5, -1)]) // 0
 */
export function samplePeak(channels) {
  let peak = 0;
  for (const ch of channels) for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
  return peak > 0 ? 20 * Math.log10(peak) : -Infinity;
}

/**
 * Pure function. The largest drop and the largest rise of a momentary-loudness series over a window of hops, relative to the levels
 * at the two ends. Used on a cross-fade: `dip` is how far the loudness falls below the quieter of the two sides, `bump` how far it rises
 * above the louder one.
 *
 * @param {number[]} series - LUFS per hop
 * @param {number} from - index of the first hop of the cross-fade
 * @param {number} to - index of the last hop
 * @param {number} margin - hops before and after used as the two sides
 * @returns {{before: number, after: number, dip: number, bump: number}} dip and bump in LU (>= 0)
 * @example fadeExtremes([-20, -20, -20, -23, -20, -20, -20], 2, 4, 2).dip // 3
 */
export function fadeExtremes(series, from, to, margin) {
  const mean = list => list.reduce((s, v) => s + v, 0) / list.length;
  const before = mean(series.slice(Math.max(0, from - margin), from)), after = mean(series.slice(to + 1, to + 1 + margin));
  const inside = series.slice(from, to + 1);
  return {before, after, dip: Math.max(0, Math.min(before, after) - Math.min(...inside)), bump: Math.max(0, Math.max(...inside) - Math.max(before, after))};
}

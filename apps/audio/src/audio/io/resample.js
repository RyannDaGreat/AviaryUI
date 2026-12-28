/**
 * Sample rate conversion for the encoders that need a fixed rate (MP3: 32/44.1/48 kHz, Opus: 48 kHz) and for WAV files
 * the browser cannot decode itself.
 *
 * Method: band-limited interpolation with a Kaiser-windowed sinc kernel (Smith, "Digital Audio Resampling").
 * Each output sample at input position t is
 *
 *     y(t) = sum_i x[i] · c · h(c · (t - i)),   h(u) = sinc(u) · kaiser(u / HALF_WIDTH),   |u| < HALF_WIDTH
 *
 * where c = ROLL_OFF · min(1, toRate / fromRate) is the cutoff as a fraction of the input Nyquist. When downsampling,
 * c < 1 stretches the kernel so it also low-passes below the new Nyquist (no aliasing). h is tabulated once at
 * TABLE_STEPS points per zero crossing and linearly interpolated. Samples before the start or after the end count as 0.
 */

// Zero crossings of the sinc on each side. 16 gives a 32-tap kernel (at c = 1): a good stopband for export to lossy
// codecs at a few hundred ms per minute of stereo audio.
const HALF_WIDTH = 16;
// Kaiser window shape. beta 8 gives about 80 dB stopband attenuation (Kaiser's formula A ≈ beta / 0.1102 + 8.7).
const KAISER_BETA = 8;
// Cutoff at 95% of the lower Nyquist, so the transition band ends near Nyquist instead of starting there.
const ROLL_OFF = 0.95;
// Kernel table resolution per zero crossing; linear interpolation between entries has error far below the stopband.
const TABLE_STEPS = 512;
// Terms of the I0 power series; the terms for beta = 8 are below 1e-17 relative after 30.
const BESSEL_TERMS = 30;

/**
 * Pure function. Modified Bessel function of the first kind, order 0, by its power series sum_k ((x/2)^k / k!)^2.
 *
 * @param {number} x
 * @returns {number}
 *
 * @example
 * besselI0(0) // 1
 * besselI0(1) // 1.2660658777520082
 */
export function besselI0(x) {
  let sum = 1;
  let term = 1;
  for (let k = 1; k < BESSEL_TERMS; k++) {
    term *= x / 2 / k;
    sum += term * term;
  }
  return sum;
}

/**
 * Pure function. Tabulates h(u) = sinc(u) · kaiser(u / halfWidth) for u = 0, 1/steps, ..., halfWidth (plus one zero
 * entry past the end, so interpolation never reads out of bounds).
 *
 * @param {number} halfWidth  Zero crossings per side
 * @param {number} beta       Kaiser shape
 * @param {number} steps      Entries per unit of u
 * @returns {Float64Array}    [halfWidth * steps + 2]
 *
 * @example
 * const table = makeKernelTable(16, 8, 512);
 * table[0]    // 1   (h(0))
 * table[512]  // ≈ 0 (h(1), the first zero crossing)
 */
export function makeKernelTable(halfWidth, beta, steps) {
  const table = new Float64Array(halfWidth * steps + 2);
  const norm = besselI0(beta);
  for (let j = 0; j <= halfWidth * steps; j++) {
    const u = j / steps;
    const sinc = u === 0 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u);
    const r = u / halfWidth;
    table[j] = (sinc * besselI0(beta * Math.sqrt(Math.max(0, 1 - r * r)))) / norm;
  }
  return table;
}

const KERNEL = makeKernelTable(HALF_WIDTH, KAISER_BETA, TABLE_STEPS);

/**
 * Pure function. Resamples one channel with the windowed-sinc kernel described at the top of this file.
 *
 * @param {Float32Array} input   [N] at fromRate
 * @param {number} fromRate      Hz
 * @param {number} toRate        Hz
 * @returns {Float32Array}       [round(N * toRate / fromRate)] at toRate
 *
 * @example
 * resampleChannel(new Float32Array(44100).fill(0.5), 44100, 48000).length // 48000
 * resampleChannel(new Float32Array(44100).fill(0.5), 44100, 48000)[24000]  // ≈ 0.5 (DC passes unchanged)
 */
export function resampleChannel(input, fromRate, toRate) {
  if (fromRate === toRate) return input;
  const ratio = toRate / fromRate;
  const cutoff = ROLL_OFF * Math.min(1, ratio);
  const reach = HALF_WIDTH / cutoff; // kernel half width in input samples
  const output = new Float32Array(Math.round(input.length * ratio));
  const last = input.length - 1;
  const step = cutoff * TABLE_STEPS; // table entries per input sample of distance
  for (let j = 0; j < output.length; j++) {
    const t = j / ratio;
    const first = Math.max(0, Math.ceil(t - reach));
    const end = Math.min(last, Math.floor(t + reach));
    let sum = 0;
    for (let i = first; i <= end; i++) {
      const pos = Math.abs(t - i) * step;
      const k = pos | 0;
      const frac = pos - k;
      sum += input[i] * (KERNEL[k] + (KERNEL[k + 1] - KERNEL[k]) * frac);
    }
    output[j] = sum * cutoff;
  }
  return output;
}

/**
 * Pure function. Resamples every channel; returns the input unchanged when the rates match.
 *
 * @param {Float32Array[]} channels [C][N] at fromRate
 * @param {number} fromRate
 * @param {number} toRate
 * @returns {Float32Array[]} [C][round(N * toRate / fromRate)]
 *
 * @example
 * resample([new Float32Array(22050), new Float32Array(22050)], 22050, 48000).map((c) => c.length) // [48000, 48000]
 */
export function resample(channels, fromRate, toRate) {
  if (!(fromRate > 0 && toRate > 0)) throw new Error(`resample: bad sample rates ${fromRate} -> ${toRate}`);
  return channels.map((channel) => resampleChannel(channel, fromRate, toRate));
}

/**
 * The built-in drum kit, synthesized from plain math (no Web Audio nodes), so it is deterministic and runs in node too.
 * Every name in KIT_SAMPLES has a recipe here: kicks, snares, hats and toms come from data tables run through one
 * generator per family; the one-off sounds (clap, ride, crash, vinyl, riser, ...) have their own small functions.
 * Each sample gets its own seeded random stream (from its name), so one recipe change never alters another sample.
 */
import {KIT_SAMPLES} from "../model/specs.js";

const TAU = 2 * Math.PI;
const T60_DECADES = 3;                 // a T60 decay falls 60 dB, which is 3 decades of amplitude
const BUTTERWORTH_Q = Math.SQRT1_2;    // flattest passband for a 2-pole filter
const BROAD_Q = 1;                    // ~1.4-octave bandpass: a broad noise color, not a pitch
const NYQUIST_SAFE_FRACTION = 0.49;    // RBJ biquads break at and above Nyquist: keep cutoffs just below it
const SWEEP_BLOCK = 32;                // swept filters recompute coefficients every this many samples (smooth, cheap)
const FNV_OFFSET = 2166136261;         // FNV-1a 32-bit hash constants (seed per sample name)
const FNV_PRIME = 16777619;
const UINT32_RANGE = 4294967296;       // 2^32: maps a uint32 to [0, 1)

const PEAK_LEVEL = 0.9;                // every sample is peak-normalized here: headroom without sounding quiet
const DC_CUTOFF_HZ = 10;               // DC blocker corner: far below any kick fundamental (~32 Hz lowest)
const FADE_IN_SECONDS = 0.0003;        // a few samples of ramp so a noise attack never starts on a digital step
const FADE_OUT_SECONDS = 0.012;        // end fade to exact zero: no click when the sample stops

/** 808 metallic oscillator frequencies (Hz): six inharmonic square waves that make its hats and cymbal. */
const METAL_HZ = [205.3, 304.4, 369.6, 522.7, 540, 800];

// ---------------------------------------------------------------------------------------------------------------
// Randomness

/**
 * Pure function. Seeded mulberry32 generator; the returned function advances its own private state on each call.
 *
 * @param {number} seed - any 32-bit integer
 * @returns {() => number} uniform numbers in [0, 1)
 * @example mulberry32(1)()  // 0.6270739405881613 (same every run)
 */
function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE;
  };
}

/**
 * Pure function. FNV-1a hash of a name: the seed of that sample's random stream.
 *
 * @param {string} name
 * @returns {number} uint32
 * @example seedFromName("kick-909")  // a fixed uint32, different from seedFromName("kick-punch")
 */
function seedFromName(name) {
  let hash = FNV_OFFSET;
  for (const char of name) hash = Math.imul(hash ^ char.codePointAt(0), FNV_PRIME);
  return hash >>> 0;
}

/**
 * Near-pure function (advances rng). White noise, uniform in [-1, 1).
 *
 * @param {() => number} rng
 * @param {number} length - samples
 * @returns {Float32Array}
 * @example whiteNoise(mulberry32(1), 3)  // Float32Array [0.254, ...]
 */
function whiteNoise(rng, length) {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = 2 * rng() - 1;
  return out;
}

/**
 * Near-pure function (advances rng). Uniform number in [low, high).
 *
 * @example between(rng, 200, 900)  // e.g. 513.2
 */
function between(rng, low, high) {
  return low + (high - low) * rng();
}

// ---------------------------------------------------------------------------------------------------------------
// Signals and envelopes

/**
 * Pure function. Value or time function, read at a time: lets every "Hz" argument be a constant or a sweep.
 *
 * @param {number | ((seconds: number) => number)} value
 * @param {number} seconds
 * @returns {number}
 * @example at(440, 1)            // 440
 * @example at(t => 100 * t, 2)   // 200
 */
function at(value, seconds) {
  return typeof value === "function" ? value(seconds) : value;
}

/**
 * Pure function. Sine oscillator with a constant or swept frequency (phase accumulates, so sweeps are click-free).
 *
 * @param {number} length - samples
 * @param {number} sampleRate
 * @param {number | ((seconds: number) => number)} hz
 * @returns {Float32Array} starts at phase 0 (value 0)
 * @example sine(4, 4, 1)  // Float32Array [0, 1, ~0, -1]
 */
function sine(length, sampleRate, hz) {
  const out = new Float32Array(length);
  let phase = 0;
  for (let i = 0; i < length; i++) {
    out[i] = Math.sin(TAU * phase);
    phase += at(hz, i / sampleRate) / sampleRate;
    phase -= Math.floor(phase);
  }
  return out;
}

/**
 * Pure function. PolyBLEP correction that smooths a waveform step at phase 0 (removes most aliasing).
 *
 * @param {number} phase - 0..1
 * @param {number} step - phase increment per sample
 * @returns {number}
 * @example polyBlep(0.5, 0.01)  // 0 (far from the step)
 * @example polyBlep(0, 0.01)    // -1 (at the step)
 */
function polyBlep(phase, step) {
  if (phase < step) {
    const x = phase / step;
    return x + x - x * x - 1;
  }
  if (phase > 1 - step) {
    const x = (phase - 1) / step;
    return x * x + x + x + 1;
  }
  return 0;
}

/**
 * Near-pure function (advances rng for start phases). Average of band-limited square waves: the 808 "metal" source.
 *
 * @param {number} length - samples
 * @param {number} sampleRate
 * @param {number[]} freqs - Hz
 * @param {() => number} rng
 * @returns {Float32Array} in [-1, 1]
 * @example squareCluster(48000, 48000, METAL_HZ, rng)  // one second of 808 hat source
 */
function squareCluster(length, sampleRate, freqs, rng) {
  const out = new Float32Array(length);
  for (const hz of freqs) {
    const step = hz / sampleRate;
    let phase = rng();
    for (let i = 0; i < length; i++) {
      const naive = phase < 0.5 ? 1 : -1;
      out[i] += (naive + polyBlep(phase, step) - polyBlep((phase + 0.5) % 1, step)) / freqs.length;
      phase += step;
      if (phase >= 1) phase -= 1;
    }
  }
  return out;
}

/**
 * Pure function. Envelope: linear attack, hold at 1, then exponential decay reaching -60 dB after `t60` seconds.
 *
 * @param {number} length - samples
 * @param {number} sampleRate
 * @param {{attack?: number, hold?: number, t60: number}} shape - seconds
 * @returns {Float32Array}
 * @example decayEnvelope(48000, 48000, {t60: 0.5})  // 1 → 0.001 at 0.5 s → 1e-6 at 1 s
 */
function decayEnvelope(length, sampleRate, {attack = 0, hold = 0, t60}) {
  const out = new Float32Array(length);
  const attackSamples = attack * sampleRate;
  const decayStart = (attack + hold) * sampleRate;
  const ratio = 10 ** (-T60_DECADES / (t60 * sampleRate));
  let level = 1;
  for (let i = 0; i < length; i++) {
    if (i < attackSamples) out[i] = i / attackSamples;
    else if (i < decayStart) out[i] = 1;
    else {
      out[i] = level;
      level *= ratio;
    }
  }
  return out;
}

/**
 * Pure function. Elementwise product (signal × envelope); the result has the shorter length.
 *
 * @param {Float32Array} a
 * @param {Float32Array} b
 * @returns {Float32Array}
 * @example multiply(Float32Array.of(1, 2), Float32Array.of(0.5, 0.5))  // Float32Array [0.5, 1]
 */
function multiply(a, b) {
  const out = new Float32Array(Math.min(a.length, b.length));
  for (let i = 0; i < out.length; i++) out[i] = a[i] * b[i];
  return out;
}

/**
 * Pure function. Sum of gained, optionally delayed layers into a buffer of `length` samples (overhang is cut).
 *
 * @param {number} length - samples
 * @param {Array<[Float32Array, number, number?]>} layers - [signal, gain, offset samples (default 0)]
 * @returns {Float32Array}
 * @example mix(3, [[Float32Array.of(1, 1), 0.5], [Float32Array.of(1), 1, 2]])  // Float32Array [0.5, 0.5, 1]
 */
function mix(length, layers) {
  const out = new Float32Array(length);
  for (const [signal, gain, offset = 0] of layers) {
    const end = Math.min(length, offset + signal.length);
    for (let i = offset; i < end; i++) out[i] += gain * signal[i - offset];
  }
  return out;
}

/**
 * Pure function. Scale a signal so its largest absolute value is 1 (lets a drive amount mean the same on any mix).
 *
 * @param {Float32Array} signal
 * @returns {Float32Array}
 * @example normalizePeak(Float32Array.of(0.5, -2))  // Float32Array [0.25, -1]
 */
function normalizePeak(signal) {
  let max = 0;
  for (const x of signal) max = Math.max(max, Math.abs(x));
  if (!(max > 0)) throw new Error(`Cannot normalize a silent or NaN signal (peak ${max})`);
  return signal.map(x => x / max);
}

/**
 * Pure function. Soft tanh saturation normalized so a full-scale input stays full scale; drive 0 passes through.
 *
 * @param {Float32Array} signal
 * @param {number} drive - 0 = clean, ~1 = warm, ~3 = crunchy
 * @returns {Float32Array}
 * @example saturate(Float32Array.of(0.5, 1), 2)  // Float32Array [~0.79, 1]
 */
function saturate(signal, drive) {
  if (drive === 0) return signal;
  const norm = Math.tanh(drive);
  return signal.map(x => Math.tanh(drive * x) / norm);
}

/**
 * Pure function. Peak-normalize then saturate: tames a noise source's random spikes (crest factor) so its level is
 * set by its body, not by one sample. The result peaks at 1.
 *
 * @param {Float32Array} signal
 * @param {number} drive - higher = denser, more even (3 ≈ noise with ~2x lower crest factor)
 * @returns {Float32Array}
 * @example squash(Float32Array.of(0.1, -0.5, 1), 3)  // Float32Array [~0.29, ~-0.91, 1]
 */
function squash(signal, drive) {
  return saturate(normalizePeak(signal), drive);
}

/**
 * Pure function. Reversed copy.
 *
 * @param {Float32Array} signal
 * @returns {Float32Array}
 * @example reverse(Float32Array.of(1, 2, 3))  // Float32Array [3, 2, 1]
 */
function reverse(signal) {
  return signal.slice().reverse();
}

// ---------------------------------------------------------------------------------------------------------------
// Filters

/**
 * Pure function. RBJ audio-EQ-cookbook biquad coefficients, normalized by a0. Bandpass has a 0 dB peak.
 *
 * @param {"lowpass" | "highpass" | "bandpass"} type
 * @param {number} hz - cutoff / center
 * @param {number} q
 * @param {number} sampleRate
 * @returns {{b0: number, b1: number, b2: number, a1: number, a2: number}}
 * @example biquadCoefficients("lowpass", 1000, BUTTERWORTH_Q, 48000)  // {b0: ~0.0039, ..., a1: ~-1.815, a2: ~0.831}
 */
function biquadCoefficients(type, hz, q, sampleRate) {
  const w0 = TAU * Math.min(hz, sampleRate * NYQUIST_SAFE_FRACTION) / sampleRate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  let b0, b1, b2;
  if (type === "lowpass") [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
  else if (type === "highpass") [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
  else if (type === "bandpass") [b0, b1, b2] = [alpha, 0, -alpha];
  else throw new Error(`Unknown filter type: ${type}`);
  const a0 = 1 + alpha;
  return {b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: -2 * cos / a0, a2: (1 - alpha) / a0};
}

/**
 * Pure function. Biquad filter (direct form I) with a constant or swept cutoff; sweeps update every SWEEP_BLOCK samples.
 *
 * @param {Float32Array} signal
 * @param {"lowpass" | "highpass" | "bandpass"} type
 * @param {number | ((seconds: number) => number)} hz
 * @param {number} q
 * @param {number} sampleRate
 * @returns {Float32Array}
 * @example filter(noise, "highpass", 7000, BUTTERWORTH_Q, 48000)        // hiss above 7 kHz
 * @example filter(noise, "bandpass", t => 300 * 2 ** t, 2, 48000)      // band rising one octave per second
 */
function filter(signal, type, hz, q, sampleRate) {
  const out = new Float32Array(signal.length);
  let c = biquadCoefficients(type, at(hz, 0), q, sampleRate);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < signal.length; i++) {
    if (typeof hz === "function" && i % SWEEP_BLOCK === 0) c = biquadCoefficients(type, hz(i / sampleRate), q, sampleRate);
    const x = signal[i];
    const y = c.b0 * x + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    out[i] = y;
  }
  return out;
}

/**
 * Pure function. Filter treating the signal as a loop (runs it twice, keeps the second pass), so a looped result
 * has no seam where the filter state would otherwise restart.
 *
 * @param {Float32Array} signal
 * @param {"lowpass" | "highpass" | "bandpass"} type
 * @param {number} hz
 * @param {number} q
 * @param {number} sampleRate
 * @returns {Float32Array}
 * @example filterLoop(noise, "lowpass", 60, BUTTERWORTH_Q, 48000)  // rumble whose end flows into its start
 */
function filterLoop(signal, type, hz, q, sampleRate) {
  const twice = new Float32Array(signal.length * 2);
  twice.set(signal);
  twice.set(signal, signal.length);
  return filter(twice, type, hz, q, sampleRate).slice(signal.length);
}

/**
 * Pure function. One-pole DC blocker (y = x - x_prev + R·y_prev) with its corner at DC_CUTOFF_HZ.
 *
 * @param {Float32Array} signal
 * @param {number} sampleRate
 * @returns {Float32Array}
 * @example removeDc(Float32Array.of(1, 1, 1), 48000)  // Float32Array [1, ~0.9987, ~0.9974] → decays to 0
 */
function removeDc(signal, sampleRate) {
  const r = Math.exp(-TAU * DC_CUTOFF_HZ / sampleRate);
  const out = new Float32Array(signal.length);
  let x1 = 0, y1 = 0;
  for (let i = 0; i < signal.length; i++) {
    y1 = signal[i] - x1 + r * y1;
    x1 = signal[i];
    out[i] = y1;
  }
  return out;
}

/**
 * Near-pure function (advances rng). Band of noise: white noise through a highpass then a lowpass.
 *
 * @param {() => number} rng
 * @param {number} length - samples
 * @param {number} lowHz - highpass corner
 * @param {number} highHz - lowpass corner
 * @param {number} sampleRate
 * @returns {Float32Array}
 * @example noiseBand(rng, 4800, 1500, 9000, 48000)  // 0.1 s of snare-wire hiss
 */
function noiseBand(rng, length, lowHz, highHz, sampleRate) {
  const highpassed = filter(whiteNoise(rng, length), "highpass", lowHz, BUTTERWORTH_Q, sampleRate);
  return filter(highpassed, "lowpass", highHz, BUTTERWORTH_Q, sampleRate);
}

// ---------------------------------------------------------------------------------------------------------------
// Finishing

/**
 * Pure function. Final polish shared by every sample: DC removal, start ramp, end fade to exact zero, and peak
 * normalization (one gain for all channels, so the stereo image is kept).
 *
 * @param {Float32Array[]} channels
 * @param {number} sampleRate
 * @param {{peak?: number, fadeIn?: number, fadeOut?: number, dcBlock?: boolean}} options - seconds for fades
 * @returns {Float32Array[]} peak = options.peak, first ramp sample and last sample exactly 0
 * @example finish([kickSignal], 48000, {})  // [kick normalized to 0.9 peak, ending at 0]
 */
function finish(channels, sampleRate, {peak = PEAK_LEVEL, fadeIn = FADE_IN_SECONDS, fadeOut = FADE_OUT_SECONDS, dcBlock = true}) {
  const faded = channels.map(channel => {
    const out = dcBlock ? removeDc(channel, sampleRate) : channel.slice();
    const inSamples = Math.max(1, Math.round(fadeIn * sampleRate));
    const outSamples = Math.max(1, Math.round(fadeOut * sampleRate));
    for (let i = 0; i < inSamples; i++) out[i] *= i / inSamples;
    for (let i = 0; i < outSamples; i++) out[out.length - 1 - i] *= i / outSamples;
    return out;
  });
  let max = 0;
  for (const channel of faded) for (const x of channel) max = Math.max(max, Math.abs(x));
  if (!(max > 0)) throw new Error(`Kit sample is silent or NaN (peak ${max})`);
  return faded.map(channel => channel.map(x => x * peak / max));
}

// ---------------------------------------------------------------------------------------------------------------
// Kicks: a sine whose pitch falls from startHz to endHz (time constant pitchTau), a noise click, drive, tone.

const KICK_CLICK_Q = 0.8;       // broad click band
const KICK_CLICK_DRIVE = 3;     // the click noise is squashed to a dense, even tick (no single spike sets the level)
const KICK_DUST_HZ = 3000;      // dust hiss lives under the lofi lowpass

/**
 * Kick recipes. Seconds, Hz, drive (tanh). click: beater transient gain vs the body (peak), clickHz its band,
 * clickT60 its length (a beater tick is ~3-8 ms); dust: lofi hiss gain.
 */
const KICKS = {
  "kick-punch": {seconds: 0.6, startHz: 340, endHz: 52, pitchTau: 0.016, hold: 0.025, t60: 0.5, click: 1.5, clickHz: 2200, clickT60: 0.014, drive: 1.4, dust: 0},
  "kick-deep": {seconds: 1.1, startHz: 150, endHz: 44, pitchTau: 0.04, hold: 0.12, t60: 1.0, click: 0.1, clickHz: 1500, clickT60: 0.008, drive: 1.1, dust: 0, lowpassHz: 2500},
  "kick-909": {seconds: 0.8, startHz: 240, endHz: 50, pitchTau: 0.015, hold: 0.03, t60: 0.7, click: 1.1, clickHz: 1800, clickT60: 0.012, drive: 1.2, dust: 0},
  "kick-lofi": {seconds: 0.6, startHz: 190, endHz: 50, pitchTau: 0.022, hold: 0.02, t60: 0.45, click: 0.2, clickHz: 1500, clickT60: 0.008, drive: 2, dust: 0.04, lowpassHz: 900},
  "kick-dnb": {seconds: 0.35, startHz: 280, endHz: 58, pitchTau: 0.011, hold: 0.012, t60: 0.25, click: 1.6, clickHz: 2800, clickT60: 0.011, drive: 1.8, dust: 0},
};

/**
 * Near-pure function (advances rng). One kick from a KICKS recipe.
 *
 * @param {object} p - a KICKS entry
 * @param {number} sampleRate
 * @param {() => number} rng
 * @returns {Float32Array[]} mono
 * @example kick(KICKS["kick-909"], 48000, rng)  // [Float32Array(38400)] sweep ~240 → 50 Hz
 */
function kick(p, sampleRate, rng) {
  const length = Math.round(p.seconds * sampleRate);
  const hz = t => p.endHz + (p.startHz - p.endHz) * Math.exp(-t / p.pitchTau);
  const body = multiply(sine(length, sampleRate, hz), decayEnvelope(length, sampleRate, {hold: p.hold, t60: p.t60}));
  const clickNoise = squash(filter(whiteNoise(rng, length), "bandpass", p.clickHz, KICK_CLICK_Q, sampleRate), KICK_CLICK_DRIVE);
  const click = multiply(clickNoise, decayEnvelope(length, sampleRate, {t60: p.clickT60}));
  const dustNoise = filter(whiteNoise(rng, length), "lowpass", KICK_DUST_HZ, BUTTERWORTH_Q, sampleRate);
  const dust = multiply(dustNoise, decayEnvelope(length, sampleRate, {t60: p.seconds}));
  const driven = saturate(normalizePeak(mix(length, [[body, 1], [click, p.click], [dust, p.dust]])), p.drive);
  return [p.lowpassHz ? filter(driven, "lowpass", p.lowpassHz, BUTTERWORTH_Q, sampleRate) : driven];
}

// ---------------------------------------------------------------------------------------------------------------
// Snares: two detuned sine modes with a pitch drop (the shell) + a band of noise with its own decay (the wires).

const SNARE_BEND_TAU = 0.012;   // the head's pitch settles within ~30 ms of the hit
const NOISE_SQUASH = 3;         // snare/clap noise is squashed before its envelope: hits as loud as a kick at the same peak
const SNARE_HISS = 0.02;        // lofi snare: constant tape/vinyl hiss level
const SNARE_HISS_LOW_HZ = 200;  // hiss band bottom: no rumble added under the snare

/** Snare recipes. modes: [Hz, gain]; bend: start pitch ratio above the mode; noise band Hz; T60 decays; gains. */
const SNARES = {
  "snare-tight": {seconds: 0.35, modes: [[205, 1], [345, 0.6]], bend: 0.5, bodyT60: 0.12, body: 0.8, noiseLowHz: 2000, noiseHighHz: 11000, noiseT60: 0.22, noise: 1.6, drive: 2},
  "snare-fat": {seconds: 0.6, modes: [[180, 1], [290, 0.7]], bend: 0.6, bodyT60: 0.25, body: 1.3, noiseLowHz: 900, noiseHighHz: 8000, noiseT60: 0.45, noise: 1.8, drive: 2.2},
  "snare-lofi": {seconds: 0.45, modes: [[190, 1], [320, 0.6]], bend: 0.5, bodyT60: 0.16, body: 1, noiseLowHz: 1000, noiseHighHz: 5000, noiseT60: 0.3, noise: 1.5, drive: 2.6, lowpassHz: 4500, hiss: SNARE_HISS},
  "snare-dnb": {seconds: 0.3, modes: [[235, 1], [385, 0.7]], bend: 0.6, bodyT60: 0.1, body: 0.8, noiseLowHz: 2500, noiseHighHz: 14000, noiseT60: 0.2, noise: 1.8, drive: 2.2},
};

/**
 * Near-pure function (advances rng). One snare from a SNARES recipe.
 *
 * @param {object} p - a SNARES entry
 * @param {number} sampleRate
 * @param {() => number} rng
 * @returns {Float32Array[]} mono
 * @example snare(SNARES["snare-fat"], 48000, rng)  // [Float32Array(28800)]
 */
function snare(p, sampleRate, rng) {
  const length = Math.round(p.seconds * sampleRate);
  const bend = t => 1 + p.bend * Math.exp(-t / SNARE_BEND_TAU);
  const shell = mix(length, p.modes.map(([hz, gain]) => [sine(length, sampleRate, t => hz * bend(t)), gain]));
  const body = multiply(shell, decayEnvelope(length, sampleRate, {t60: p.bodyT60}));
  const wireNoise = squash(noiseBand(rng, length, p.noiseLowHz, p.noiseHighHz, sampleRate), NOISE_SQUASH);
  const wires = multiply(wireNoise, decayEnvelope(length, sampleRate, {t60: p.noiseT60}));
  const driven = saturate(normalizePeak(mix(length, [[body, p.body], [wires, p.noise]])), p.drive);
  if (!p.lowpassHz) return [driven];
  const toned = filter(driven, "lowpass", p.lowpassHz, BUTTERWORTH_Q, sampleRate);
  return [mix(length, [[toned, 1], [noiseBand(rng, length, SNARE_HISS_LOW_HZ, p.lowpassHz, sampleRate), p.hiss]])];
}

// ---------------------------------------------------------------------------------------------------------------
// Hats: the 808 six-square metal cluster (plus a little noise), bandpassed high and highpassed, then a decay.

/** Hat recipes. pitch scales METAL_HZ; band Hz/Q; highpass Hz; noise gain vs the metal; attack/T60 seconds. */
const HATS = {
  "hat-closed": {seconds: 0.14, pitch: 1, bandHz: 9000, bandQ: 1.2, highpassHz: 7000, noise: 0.08, attack: 0, t60: 0.07},
  "hat-open": {seconds: 0.75, pitch: 1, bandHz: 8500, bandQ: 1, highpassHz: 6500, noise: 0.08, attack: 0, t60: 0.65},
  "hat-pedal": {seconds: 0.12, pitch: 0.95, bandHz: 7500, bandQ: 1.4, highpassHz: 6000, noise: 0.05, attack: 0.004, t60: 0.045},
};

/**
 * Near-pure function (advances rng). One hat from a HATS recipe.
 *
 * @param {object} p - a HATS entry
 * @param {number} sampleRate
 * @param {() => number} rng
 * @returns {Float32Array[]} mono
 * @example hat(HATS["hat-closed"], 48000, rng)  // [Float32Array(6720)], energy above 6 kHz
 */
function hat(p, sampleRate, rng) {
  const length = Math.round(p.seconds * sampleRate);
  const metal = squareCluster(length, sampleRate, METAL_HZ.map(hz => hz * p.pitch), rng);
  const source = mix(length, [[metal, 1], [whiteNoise(rng, length), p.noise]]);
  const banded = filter(source, "bandpass", p.bandHz, p.bandQ, sampleRate);
  const bright = filter(banded, "highpass", p.highpassHz, BUTTERWORTH_Q, sampleRate);
  return [multiply(bright, decayEnvelope(length, sampleRate, {attack: p.attack, t60: p.t60}))];
}

// ---------------------------------------------------------------------------------------------------------------
// Toms and conga: a pitched sine with a drop, an inharmonic overtone, and a short stick-noise.

const TOM_BEND_TAU = 0.05;       // tom heads settle slower than snares
const TOM_OVERTONE_RATIO = 1.59; // first inharmonic membrane mode (circular membrane (1,1) / (0,1))
const TOM_STICK_T60 = 0.04;      // stick noise is over quickly

/** Tom recipes. hz: settled pitch; bend: start pitch ratio above it; T60 seconds; gains vs the fundamental. */
const TOMS = {
  "tom-low": {seconds: 0.8, hz: 82, bend: 0.45, t60: 0.75, overtone: 0.25, overtoneT60: 0.25, stick: 0.15, stickHz: 1200, drive: 1.3},
  "tom-mid": {seconds: 0.65, hz: 123, bend: 0.4, t60: 0.6, overtone: 0.25, overtoneT60: 0.2, stick: 0.15, stickHz: 1600, drive: 1.3},
  "tom-high": {seconds: 0.55, hz: 175, bend: 0.35, t60: 0.5, overtone: 0.25, overtoneT60: 0.16, stick: 0.15, stickHz: 2000, drive: 1.3},
  "conga": {seconds: 0.4, hz: 340, bend: 0.12, t60: 0.32, overtone: 0.3, overtoneT60: 0.06, stick: 0.25, stickHz: 2500, drive: 1, overtoneRatio: 2.73},
};

/**
 * Near-pure function (advances rng). One tom (or conga) from a TOMS recipe.
 *
 * @param {object} p - a TOMS entry
 * @param {number} sampleRate
 * @param {() => number} rng
 * @returns {Float32Array[]} mono
 * @example tom(TOMS["tom-low"], 48000, rng)  // [Float32Array(38400)] ~120 → 82 Hz
 */
function tom(p, sampleRate, rng) {
  const length = Math.round(p.seconds * sampleRate);
  const bend = t => 1 + p.bend * Math.exp(-t / TOM_BEND_TAU);
  const ratio = p.overtoneRatio ?? TOM_OVERTONE_RATIO;
  const fundamental = multiply(sine(length, sampleRate, t => p.hz * bend(t)), decayEnvelope(length, sampleRate, {t60: p.t60}));
  const overtone = multiply(sine(length, sampleRate, t => p.hz * ratio * bend(t)), decayEnvelope(length, sampleRate, {t60: p.overtoneT60}));
  const stickNoise = filter(whiteNoise(rng, length), "bandpass", p.stickHz, BROAD_Q, sampleRate);
  const stick = multiply(stickNoise, decayEnvelope(length, sampleRate, {t60: TOM_STICK_T60}));
  return [saturate(normalizePeak(mix(length, [[fundamental, 1], [overtone, p.overtone], [stick, p.stick]])), p.drive)];
}

// ---------------------------------------------------------------------------------------------------------------
// Clap: several hands ~10 ms apart, then a short bandpassed noise "room" tail (decorrelated per channel).

const CLAP_SECONDS = 0.45;               // the tail is ~-65 dB by then
const CLAP_BURST_GAP_SECONDS = 0.011;       // real claps: 3-4 hands ~10 ms apart
const CLAP_BURST_GAINS = [0.75, 0.9, 0.7, 1]; // the last hand lands the loudest, into the tail
const CLAP_BURST_T60 = 0.018;               // each hand's slap dies before the next one
const CLAP_BAND_HZ = 1200;                  // clap energy centers around 1-1.5 kHz
const CLAP_BAND_Q = 1.3;
const CLAP_TAIL_T60 = 0.35;
const CLAP_TAIL_GAIN = 0.55;
const CLAP_LOW_CUT_HZ = 350;                // no boom in a clap
const CLAP_GLUE_DRIVE = 2.5;                 // squash bursts and tail together: a clap hits dense, like a compressed sample

/**
 * Near-pure function (advances rng). Stereo clap: identical bursts, decorrelated tails.
 *
 * @param {number} sampleRate
 * @param {() => number} rng
 * @returns {Float32Array[]} [left, right]
 * @example clap(48000, rng)  // two Float32Array(21600), four onsets in the first 35 ms
 */
function clap(sampleRate, rng) {
  const length = Math.round(CLAP_SECONDS * sampleRate);
  const gap = Math.round(CLAP_BURST_GAP_SECONDS * sampleRate);
  const clapNoise = samples => squash(filter(whiteNoise(rng, samples), "bandpass", CLAP_BAND_HZ, CLAP_BAND_Q, sampleRate), NOISE_SQUASH);
  const burstLength = Math.round(CLAP_BURST_T60 * sampleRate);
  const burstEnvelope = decayEnvelope(burstLength, sampleRate, {t60: CLAP_BURST_T60});
  const bursts = CLAP_BURST_GAINS.map((gain, index) => [multiply(clapNoise(burstLength), burstEnvelope), gain, index * gap]);
  const tailStart = (CLAP_BURST_GAINS.length - 1) * gap;
  const tailEnvelope = decayEnvelope(length, sampleRate, {t60: CLAP_TAIL_T60});
  return [0, 1].map(() => {
    const raw = mix(length, [...bursts, [multiply(clapNoise(length), tailEnvelope), CLAP_TAIL_GAIN, tailStart]]);
    return filter(squash(raw, CLAP_GLUE_DRIVE), "highpass", CLAP_LOW_CUT_HZ, BUTTERWORTH_Q, sampleRate);
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Rim, snap, shaker, cowbell, woodblock: short one-offs.

const RIM_SECONDS = 0.1;
const RIM_TONES = [[455, 0.7], [1667, 0.6]];  // 808 rimshot: two bridged-T resonators
const RIM_T60 = 0.035;
const RIM_CLICK_HZ = 5000;
const RIM_CLICK_T60 = 0.008;
const RIM_CLICK_GAIN = 0.3;                   // a tick on top of the tones, not a noise hit
const RIM_LOW_CUT_HZ = 300;
const RIM_DRIVE = 3;                          // the 808 rim is clipped hard: that is its "knock"

/**
 * Near-pure function (advances rng). 808-style rimshot.
 *
 * @example rim(48000, rng)  // [Float32Array(4800)]
 */
function rim(sampleRate, rng) {
  const length = Math.round(RIM_SECONDS * sampleRate);
  const envelope = decayEnvelope(length, sampleRate, {t60: RIM_T60});
  const tones = mix(length, RIM_TONES.map(([hz, gain]) => [multiply(sine(length, sampleRate, hz), envelope), gain]));
  const clickNoise = filter(whiteNoise(rng, length), "bandpass", RIM_CLICK_HZ, BROAD_Q, sampleRate);
  const click = multiply(clickNoise, decayEnvelope(length, sampleRate, {t60: RIM_CLICK_T60}));
  const driven = saturate(normalizePeak(mix(length, [[tones, 1], [click, RIM_CLICK_GAIN]])), RIM_DRIVE);
  return [filter(driven, "highpass", RIM_LOW_CUT_HZ, BUTTERWORTH_Q, sampleRate)];
}

const SNAP_SECONDS = 0.2;
const SNAP_LAYERS = [{hz: 2300, q: 4, t60: 0.08, gain: 1}, {hz: 4800, q: 2, t60: 0.03, gain: 0.6}, {hz: 1200, q: 6, t60: 0.05, gain: 0.4}];  // finger snaps ring around 2-3 kHz

/**
 * Near-pure function (advances rng). Finger snap: resonant noise bands with fast decays.
 *
 * @example snap(48000, rng)  // [Float32Array(9600)]
 */
function snap(sampleRate, rng) {
  const length = Math.round(SNAP_SECONDS * sampleRate);
  return [mix(length, SNAP_LAYERS.map(({hz, q, t60, gain}) => {
    const band = filter(whiteNoise(rng, length), "bandpass", hz, q, sampleRate);
    return [multiply(band, decayEnvelope(length, sampleRate, {t60})), gain];
  }))];
}

const SHAKER_SECONDS = 0.22;
const SHAKER_ATTACK = 0.015;     // beads hit the wall over ~15 ms: a soft swell, not a click
const SHAKER_T60 = 0.16;
const SHAKER_BAND_HZ = 7000;
const SHAKER_LOW_CUT_HZ = 4000;

/**
 * Near-pure function (advances rng). Shaker: high bandpassed noise with a soft swell.
 *
 * @example shaker(48000, rng)  // [Float32Array(10560)]
 */
function shaker(sampleRate, rng) {
  const length = Math.round(SHAKER_SECONDS * sampleRate);
  const band = filter(whiteNoise(rng, length), "bandpass", SHAKER_BAND_HZ, BROAD_Q, sampleRate);
  const bright = filter(band, "highpass", SHAKER_LOW_CUT_HZ, BUTTERWORTH_Q, sampleRate);
  return [multiply(bright, decayEnvelope(length, sampleRate, {attack: SHAKER_ATTACK, t60: SHAKER_T60}))];
}

const COWBELL_SECONDS = 0.45;
const COWBELL_HZ = [540, 800];     // the 808 cowbell's two square oscillators
const COWBELL_BAND_HZ = 900;
const COWBELL_BAND_Q = 0.9;
const COWBELL_STRIKE = {t60: 0.06, gain: 0.6};  // bright initial strike...
const COWBELL_RING = {t60: 0.4, gain: 0.4};     // ...then the shorter ring the 808 is known for

/**
 * Near-pure function (advances rng for start phases). 808 cowbell.
 *
 * @example cowbell(48000, rng)  // [Float32Array(21600)]
 */
function cowbell(sampleRate, rng) {
  const length = Math.round(COWBELL_SECONDS * sampleRate);
  const squares = squareCluster(length, sampleRate, COWBELL_HZ, rng);
  const banded = filter(squares, "bandpass", COWBELL_BAND_HZ, COWBELL_BAND_Q, sampleRate);
  const envelope = mix(length, [COWBELL_STRIKE, COWBELL_RING].map(({t60, gain}) => [decayEnvelope(length, sampleRate, {t60}), gain]));
  return [multiply(banded, envelope)];
}

const WOOD_SECONDS = 0.15;
const WOOD_MODES = [{hz: 1050, t60: 0.08, gain: 1}, {hz: 2780, t60: 0.03, gain: 0.4}];  // woodblock: strong fundamental + inharmonic partial
const WOOD_BEND = 0.03;           // a tiny pitch drop on the strike
const WOOD_CLICK = {hz: 3500, t60: 0.006, gain: 0.35};

/**
 * Near-pure function (advances rng). Woodblock.
 *
 * @example woodblock(48000, rng)  // [Float32Array(7200)]
 */
function woodblock(sampleRate, rng) {
  const length = Math.round(WOOD_SECONDS * sampleRate);
  const bend = t => 1 + WOOD_BEND * Math.exp(-t / SNARE_BEND_TAU);
  const modes = WOOD_MODES.map(({hz, t60, gain}) => [multiply(sine(length, sampleRate, t => hz * bend(t)), decayEnvelope(length, sampleRate, {t60})), gain]);
  const clickNoise = filter(whiteNoise(rng, length), "bandpass", WOOD_CLICK.hz, BROAD_Q, sampleRate);
  return [mix(length, [...modes, [multiply(clickNoise, decayEnvelope(length, sampleRate, {t60: WOOD_CLICK.t60})), WOOD_CLICK.gain]])];
}

// ---------------------------------------------------------------------------------------------------------------
// Cymbals: ride and crash (and the reversed crash), stereo through per-channel noise and detune.

const STEREO_DETUNE = 0.004;                    // right channel's metal 0.4% sharp: slow beating = shimmer
const RIDE_SECONDS = 3;
const RIDE_METAL_HZ = METAL_HZ.map(hz => hz * 1.45);  // a ride's metal sits higher than a hat's source
const RIDE_WASH = {bandHz: 5500, q: 0.6, lowCutHz: 2500, t60: 3, gain: 0.55};
const RIDE_PING = {bandHz: 4200, q: 2, t60: 0.25, gain: 0.7};
/** Bell ping: inharmonic partials of the cup (Hz, gain, T60 s); higher partials die sooner, the ping lasts ~0.6 s. */
const RIDE_BELL_PARTIALS = [[742, 1, 0.9], [1093, 0.8, 0.85], [1587, 0.7, 0.75], [2213, 0.55, 0.65], [2861, 0.4, 0.55], [3420, 0.3, 0.45]];
const RIDE_BELL_GAIN = 0.18;    // per partial at gain 1; the bell sits clearly on top of the wash
const RIDE_NOISE = 0.06;

/**
 * Near-pure function (advances rng). Ride: shimmering metal wash, stick ping, bell partials on top.
 *
 * @example ride(48000, rng)  // [left, right] Float32Array(144000)
 */
function ride(sampleRate, rng) {
  const length = Math.round(RIDE_SECONDS * sampleRate);
  const bellRing = mix(length, RIDE_BELL_PARTIALS.map(([hz, gain, t60]) => [multiply(sine(length, sampleRate, hz), decayEnvelope(length, sampleRate, {t60})), gain]));
  return [0, 1].map(channel => {
    const metal = squareCluster(length, sampleRate, RIDE_METAL_HZ.map(hz => hz * (1 + channel * STEREO_DETUNE)), rng);
    const source = mix(length, [[metal, 1], [whiteNoise(rng, length), RIDE_NOISE]]);
    const washBand = filter(filter(source, "bandpass", RIDE_WASH.bandHz, RIDE_WASH.q, sampleRate), "highpass", RIDE_WASH.lowCutHz, BUTTERWORTH_Q, sampleRate);
    const pingBand = filter(source, "bandpass", RIDE_PING.bandHz, RIDE_PING.q, sampleRate);
    return mix(length, [
      [multiply(washBand, decayEnvelope(length, sampleRate, {t60: RIDE_WASH.t60})), RIDE_WASH.gain],
      [multiply(pingBand, decayEnvelope(length, sampleRate, {t60: RIDE_PING.t60})), RIDE_PING.gain],
      [bellRing, RIDE_BELL_GAIN],
    ]);
  });
}

const CRASH_SECONDS = 3.8;
const CRASH_T60 = 4.6;             // with the darkening lowpass this puts the wash at -40 dB around 2.5 s
const CRASH_LOW_CUT_HZ = 1800;
const CRASH_BRIGHT_HZ = 15000;       // lowpass at the hit...
const CRASH_DARK_HZ = 5000;          // ...closing to here over the sample: crashes darken as they ring
const CRASH_BURST = {t60: 0.3, gain: 0.4};  // the splashy first moment on top of the wash
const CRASH_METAL = 0.6;             // ring-modulated metal vs noise
const CRASH_RING_HZ = METAL_HZ.map(hz => hz * 2.17);  // second, unrelated cluster: ring mod makes it dense and clangy

/**
 * Near-pure function (advances rng). Stereo crash of a given length and decay (shared by crash and reverse-crash).
 *
 * @param {number} seconds
 * @param {number} t60
 * @param {number} sampleRate
 * @param {() => number} rng
 * @returns {Float32Array[]} [left, right]
 * @example crashChannels(3.8, 4.6, 48000, rng)  // two Float32Array(182400)
 */
function crashChannels(seconds, t60, sampleRate, rng) {
  const length = Math.round(seconds * sampleRate);
  const darken = t => CRASH_BRIGHT_HZ * (CRASH_DARK_HZ / CRASH_BRIGHT_HZ) ** (t / seconds);
  const envelope = mix(length, [[decayEnvelope(length, sampleRate, {t60}), 1 - CRASH_BURST.gain],
    [decayEnvelope(length, sampleRate, {t60: CRASH_BURST.t60}), CRASH_BURST.gain]]);
  return [0, 1].map(channel => {
    const detune = 1 + channel * STEREO_DETUNE;
    const metal = multiply(squareCluster(length, sampleRate, METAL_HZ.map(hz => hz * detune), rng),
      squareCluster(length, sampleRate, CRASH_RING_HZ.map(hz => hz * detune), rng));
    const source = mix(length, [[whiteNoise(rng, length), 1], [metal, CRASH_METAL]]);
    const bright = filter(filter(source, "highpass", CRASH_LOW_CUT_HZ, BUTTERWORTH_Q, sampleRate), "lowpass", darken, BUTTERWORTH_Q, sampleRate);
    return multiply(bright, envelope);
  });
}

/**
 * Near-pure function (advances rng). Crash cymbal.
 *
 * @example crash(48000, rng)  // [left, right]
 */
function crash(sampleRate, rng) {
  return crashChannels(CRASH_SECONDS, CRASH_T60, sampleRate, rng);
}

const REVERSE_CRASH_SECONDS = 2;
const REVERSE_CRASH_T60 = 1.8;
const REVERSE_CRASH_FADE_OUT = 0.006;  // it ends on the (reversed) hit: keep the cut-off sharp

/**
 * Near-pure function (advances rng). A crash played backwards: swells up to its end.
 *
 * @example reverseCrash(48000, rng)  // [left, right] Float32Array(96000)
 */
function reverseCrash(sampleRate, rng) {
  return crashChannels(REVERSE_CRASH_SECONDS, REVERSE_CRASH_T60, sampleRate, rng).map(reverse);
}

// ---------------------------------------------------------------------------------------------------------------
// FX: vinyl bed, riser, impact.

const VINYL_SECONDS = 4;
const VINYL_PEAK = 0.5;               // a background bed: quieter than the hits
const VINYL_LOOP_FADE = 0.003;        // fade both ends so the loop point is clean (a 6 ms dip in quiet hiss is inaudible)
const VINYL_EDGE_GUARD = 0.02;        // no click inside the loop-point fades
const CRACKLES_PER_SECOND = 14;
const POPS_PER_SECOND = 0.75;
const CRACKLE = {minSeconds: 0.0003, maxSeconds: 0.0015, minGain: 0.05, maxGain: 0.6};
const POP = {minHz: 250, maxHz: 900, t60: 0.012, minGain: 0.35, maxGain: 0.6, spike: 0.5};  // pops near crackle level: one loud pop would set the peak and bury the bed
const VINYL_HISS = {lowHz: 1500, highHz: 8000, gain: 0.05};
const VINYL_RUMBLE = {lowHz: 15, highHz: 60, gain: 0.3};  // a faint turntable rumble under the crackle

/**
 * Near-pure function (advances rng). One crackle: a random-sign spike with a ragged noise decay.
 *
 * @example crackleGrain(rng, 48000)  // Float32Array of ~15-70 samples
 */
function crackleGrain(rng, sampleRate) {
  const length = Math.max(2, Math.round(between(rng, CRACKLE.minSeconds, CRACKLE.maxSeconds) * sampleRate));
  return multiply(whiteNoise(rng, length), decayEnvelope(length, sampleRate, {t60: length / sampleRate}));
}

/**
 * Near-pure function (advances rng). One pop: a damped low tone with a spike, like a speck under the needle.
 *
 * @example popGrain(rng, 48000)  // Float32Array of 576 samples
 */
function popGrain(rng, sampleRate) {
  const length = Math.round(POP.t60 * sampleRate);
  const tone = sine(length, sampleRate, between(rng, POP.minHz, POP.maxHz));
  const spike = whiteNoise(rng, length);
  return multiply(mix(length, [[tone, 1], [spike, POP.spike]]), decayEnvelope(length, sampleRate, {t60: POP.t60}));
}

/**
 * Pure function. Mix grains into a loop of `length` samples, wrapping past the end back to the start.
 *
 * @param {number} length - samples
 * @param {Array<[Float32Array, number, number]>} grains - [signal, gain, offset]
 * @returns {Float32Array}
 * @example mixLoop(4, [[Float32Array.of(1, 1), 1, 3]])  // Float32Array [1, 0, 0, 1]
 */
function mixLoop(length, grains) {
  const out = new Float32Array(length);
  for (const [signal, gain, offset] of grains) {
    for (let i = 0; i < signal.length; i++) out[(offset + i) % length] += gain * signal[i];
  }
  return out;
}

/**
 * Near-pure function (advances rng). Loopable stereo vinyl bed: sparse crackles and pops, quiet hiss and rumble.
 *
 * @example vinyl(48000, rng)  // [left, right] Float32Array(192000), loops without a click
 */
function vinyl(sampleRate, rng) {
  const length = Math.round(VINYL_SECONDS * sampleRate);
  const guard = Math.round(VINYL_EDGE_GUARD * sampleRate);
  const place = () => Math.round(between(rng, guard, length - guard));
  const scatter = (count, makeGrain, minGain, maxGain) => Array.from({length: Math.round(count * VINYL_SECONDS)}, () => {
    const grain = makeGrain(rng, sampleRate);
    const gain = minGain * (maxGain / minGain) ** rng();  // log-uniform: many small, few loud
    const pan = rng();
    return {grain, offset: place(), gains: [gain * Math.sqrt(1 - pan), gain * Math.sqrt(pan)]};
  });
  const grains = [...scatter(CRACKLES_PER_SECOND, crackleGrain, CRACKLE.minGain, CRACKLE.maxGain), ...scatter(POPS_PER_SECOND, popGrain, POP.minGain, POP.maxGain)];
  const rumbleLow = filterLoop(whiteNoise(rng, length), "lowpass", VINYL_RUMBLE.highHz, BUTTERWORTH_Q, sampleRate);
  const rumble = filterLoop(rumbleLow, "highpass", VINYL_RUMBLE.lowHz, BUTTERWORTH_Q, sampleRate);
  return [0, 1].map(channel => {
    const clicks = mixLoop(length, grains.map(({grain, offset, gains}) => [grain, gains[channel], offset]));
    const hissLow = filterLoop(whiteNoise(rng, length), "highpass", VINYL_HISS.lowHz, BUTTERWORTH_Q, sampleRate);
    const hiss = filterLoop(hissLow, "lowpass", VINYL_HISS.highHz, BUTTERWORTH_Q, sampleRate);
    return mix(length, [[clicks, 1], [hiss, VINYL_HISS.gain], [rumble, VINYL_RUMBLE.gain]]);
  });
}

const RISER_SECONDS = 4;
const RISER_BAND = {startHz: 250, endHz: 9000, q: 1.6};   // the noise band climbs ~5 octaves
const RISER_LOW_CUT_RATIO = 0.3;      // highpass follows the band, a bit over an octave under it
const RISER_RANGE_DB = 36;            // level climbs from -36 dB to full
const RISER_TONE = {startHz: 110, endHz: 880, gain: 0.15};  // optional rising tone: 3 octaves under the noise
const RISER_TONE_OCTAVE_GAIN = 0.5;

/**
 * Near-pure function (advances rng). Noise riser: rising band, rising highpass, rising level, a rising tone.
 *
 * @example riser(48000, rng)  // [left, right] Float32Array(192000)
 */
function riser(sampleRate, rng) {
  const length = Math.round(RISER_SECONDS * sampleRate);
  const progress = t => t / RISER_SECONDS;
  const bandHz = t => RISER_BAND.startHz * (RISER_BAND.endHz / RISER_BAND.startHz) ** progress(t);
  const toneHz = t => RISER_TONE.startHz * (RISER_TONE.endHz / RISER_TONE.startHz) ** progress(t);
  const level = new Float32Array(length).map((_, i) => 10 ** (RISER_RANGE_DB * (progress(i / sampleRate) - 1) / 20));
  const tone = mix(length, [[sine(length, sampleRate, toneHz), 1], [sine(length, sampleRate, t => 2 * toneHz(t)), RISER_TONE_OCTAVE_GAIN]]);
  return [0, 1].map(() => {
    const band = filter(whiteNoise(rng, length), "bandpass", bandHz, RISER_BAND.q, sampleRate);
    const cut = filter(band, "highpass", t => RISER_LOW_CUT_RATIO * bandHz(t), BUTTERWORTH_Q, sampleRate);
    return multiply(mix(length, [[cut, 1], [tone, RISER_TONE.gain]]), level);
  });
}

const IMPACT_SECONDS = 3;
const IMPACT_BOOM = {startHz: 110, endHz: 30, pitchTau: 0.15, hold: 0.05, t60: 2.4, gain: 1};  // sub drop
const IMPACT_HIT = {lowpassHz: 2500, t60: 0.35, gain: 1.5};    // the noise smack of the hit
const IMPACT_TAIL = {startHz: 1500, endHz: 200, attack: 0.03, t60: 3, gain: 0.6};  // a darkening rumble/room tail
const IMPACT_DRIVE = 1.2;

/**
 * Near-pure function (advances rng). Cinematic impact: sub drop, noise smack, long stereo tail.
 *
 * @example impact(48000, rng)  // [left, right] Float32Array(144000)
 */
function impact(sampleRate, rng) {
  const length = Math.round(IMPACT_SECONDS * sampleRate);
  const boomHz = t => IMPACT_BOOM.endHz + (IMPACT_BOOM.startHz - IMPACT_BOOM.endHz) * Math.exp(-t / IMPACT_BOOM.pitchTau);
  const boom = multiply(sine(length, sampleRate, boomHz), decayEnvelope(length, sampleRate, IMPACT_BOOM));
  const hitNoise = filter(whiteNoise(rng, length), "lowpass", IMPACT_HIT.lowpassHz, BUTTERWORTH_Q, sampleRate);
  const hit = multiply(hitNoise, decayEnvelope(length, sampleRate, {t60: IMPACT_HIT.t60}));
  const tailHz = t => IMPACT_TAIL.startHz * (IMPACT_TAIL.endHz / IMPACT_TAIL.startHz) ** (t / IMPACT_SECONDS);
  const tailEnvelope = decayEnvelope(length, sampleRate, IMPACT_TAIL);
  return [0, 1].map(() => {
    const tail = multiply(filter(whiteNoise(rng, length), "lowpass", tailHz, BUTTERWORTH_Q, sampleRate), tailEnvelope);
    return saturate(normalizePeak(mix(length, [[boom, IMPACT_BOOM.gain], [hit, IMPACT_HIT.gain], [tail, IMPACT_TAIL.gain]])), IMPACT_DRIVE);
  });
}

// ---------------------------------------------------------------------------------------------------------------
// The kit

/**
 * Pure function. Builders for every recipe in a table, keyed by sample name.
 *
 * @param {object} table - {name: recipe}
 * @param {(recipe, sampleRate, rng) => Float32Array[]} build
 * @returns {object} {name: (sampleRate, rng) => Float32Array[]}
 * @example buildersFrom(KICKS, kick)["kick-909"](48000, rng)  // [Float32Array]
 */
function buildersFrom(table, build) {
  return Object.fromEntries(Object.entries(table).map(([name, recipe]) => [name, (sampleRate, rng) => build(recipe, sampleRate, rng)]));
}

/** Sample name → builder (sampleRate, rng) → channels. */
const BUILDERS = {
  ...buildersFrom(KICKS, kick), ...buildersFrom(SNARES, snare), ...buildersFrom(HATS, hat), ...buildersFrom(TOMS, tom),
  clap, rim, snap, shaker, ride, crash, cowbell, "perc-wood": woodblock, vinyl, riser, impact, "reverse-crash": reverseCrash,
};

/** Finishing overrides per sample (see finish); the rest use the defaults. */
const FINISH = {
  "vinyl": {peak: VINYL_PEAK, fadeIn: VINYL_LOOP_FADE, fadeOut: VINYL_LOOP_FADE, dcBlock: false},  // a DC blocker's restart would break the loop point
  "reverse-crash": {fadeOut: REVERSE_CRASH_FADE_OUT},
};

/**
 * Pure function. Synthesize every KIT_SAMPLES sound (deterministic: each name has its own fixed seed).
 *
 * @param {number} sampleRate
 * @returns {{[name: string]: Float32Array[]}} one (mono) or two (stereo) channel arrays per name, peak ~0.9 (vinyl ~0.5)
 * @example synthesizeKit(48000)["kick-909"]  // [Float32Array(38400)]
 * @example synthesizeKit(48000).crash.length // 2 (stereo)
 */
export function synthesizeKit(sampleRate) {
  const missing = KIT_SAMPLES.filter(name => !BUILDERS[name]);
  if (missing.length) throw new Error(`kit.js has no recipe for kit sample(s): ${missing.join(", ")}`);
  return Object.fromEntries(KIT_SAMPLES.map(name => {
    const channels = BUILDERS[name](sampleRate, mulberry32(seedFromName(name)));
    return [name, finish(channels, sampleRate, FINISH[name] ?? {})];
  }));
}

/**
 * Command. Synthesize the kit into AudioBuffers (allocates Web Audio objects; needs a browser AudioBuffer).
 *
 * @param {number} sampleRate - use the AudioContext's rate so no resampling happens at playback
 * @returns {Map<string, AudioBuffer>}
 */
export function kitBuffers(sampleRate) {
  return new Map(Object.entries(synthesizeKit(sampleRate)).map(([name, channels]) => {
    const buffer = new AudioBuffer({length: channels[0].length, numberOfChannels: channels.length, sampleRate});
    channels.forEach((data, index) => buffer.copyToChannel(data, index));
    return [name, buffer];
  }));
}

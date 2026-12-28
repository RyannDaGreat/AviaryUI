/** Module definitions: sources (see ../registry.js for the format). */
import {voltToHz, polyBlep, ScopeBuffer, Rng, TWO_PI, C4_HZ, clamp, dbToGain, fft} from "../dsp.js";

const SCOPE_POINTS = 128;  // display trace resolution: one point per pixel column at the default size
const SCOPE_CYCLES = 2;  // periods of the wave the panel display shows
const DRIFT_CENTS = 12;  // pitch wander at full DRIFT: enough for a warm chorus between two VCOs, never out of tune
const DRIFT_SECONDS = 1.5;  // how slowly the drift wanders
const LIN_FM_INDEX = 4;  // linear FM depth at full FM: modulator amplitude 1 swings frequency by 4x the carrier
const EXP_FM_OCTAVES = 3;  // exponential FM depth at full FM: an input of 1 bends pitch three octaves

/**
 * Pure function. Band-limited (PolyBLEP) saw for a [0, 1) phase.
 *
 * @example sawWave(0.25, 0.001) // -0.5
 * @example sawWave(0.75, 0.001) // 0.5
 */
export function sawWave(t, dt) { return 2 * t - 1 - polyBlep(t, dt); }

/**
 * Pure function. Band-limited (PolyBLEP) pulse with width pw (0..1) for a [0, 1) phase.
 *
 * @example squareWave(0.25, 0.001, 0.5) // 1
 * @example squareWave(0.75, 0.001, 0.5) // -1
 */
export function squareWave(t, dt, pw) { return (t < pw ? 1 : -1) + polyBlep(t, dt) - polyBlep((t - pw + 1) % 1, dt); }

/**
 * Pure function. Triangle in phase with a sine (0 at t = 0, peak at t = 0.25).
 *
 * @example triangleWave(0.25) // 1
 * @example triangleWave(0.75) // -1
 */
export function triangleWave(t) { return 1 - 4 * Math.abs(((t + 0.25) % 1) - 0.5); }

class VcoDsp {
  constructor(sampleRate) {
    this.sr = sampleRate; this.phase = 0; this.lastSync = 0;
    this.scope = new ScopeBuffer(SCOPE_POINTS); this.scopeSkip = 1; this.scopeCount = 0;
    this.rng = new Rng(); this.drift = 0; this.driftTarget = 0; this.driftTimer = 0;
  }
  process(n, inp, out, p, ctx) {
    const {voct, fm, sync, pwm} = inp;
    const linear = p.fmode === 1, syncOn = ctx.connected.sync;
    this.driftTimer -= n;
    if (this.driftTimer <= 0) { this.driftTarget = this.rng.bipolar(); this.driftTimer = DRIFT_SECONDS * this.sr; }
    this.drift += (this.driftTarget - this.drift) * n / (DRIFT_SECONDS * this.sr);
    const base = p.oct + (p.freq + p.fine / 100 + this.drift * p.drift * DRIFT_CENTS / 100) / 12;
    const baseHz = voltToHz(base + voct[0]);
    this.scopeSkip = Math.max(1, Math.round(SCOPE_CYCLES * this.sr / baseHz / SCOPE_POINTS));
    for (let i = 0; i < n; i++) {
      let hz;
      if (linear) hz = voltToHz(base + voct[i]) * (1 + fm[i] * p.fm * LIN_FM_INDEX);
      else hz = voltToHz(base + voct[i] + fm[i] * p.fm * EXP_FM_OCTAVES);
      const inc = hz / this.sr, dt = Math.min(Math.abs(inc), 0.5);
      if (syncOn) { const s = sync[i]; if (this.lastSync <= 0 && s > 0) this.phase = 0; this.lastSync = s; }
      const pw = Math.min(0.95, Math.max(0.05, p.pw + pwm[i] * p.pwm * 0.45));
      const t = this.phase, sn = Math.sin(TWO_PI * t), sw = sawWave(t, dt), sq = squareWave(t, dt, pw);
      out.sin[i] = sn; out.tri[i] = triangleWave(t); out.saw[i] = sw; out.sqr[i] = sq;
      this.phase += inc;
      this.phase -= Math.floor(this.phase);
      if (++this.scopeCount >= this.scopeSkip) { this.scopeCount = 0; this.scope.push(sw * 0.5 + sq * 0.25 + sn * 0.25); }
    }
  }
  ui() { return {scope: [this.scope.snapshot()]}; }
}

// ---------------------------------------------------------------- Wavetable oscillator

const WT_FRAMES = 16;  // keyframes per table: neighbours are close enough that morphing sounds continuous
const WT_TOP_HARMONICS = 512;  // richest mip level: at 55 Hz the 512th harmonic is at 28 kHz, so bass keeps its brightness
const WT_LEVELS = 10;  // mip levels, one per octave: 512, 256, ..., 1 harmonics
const WT_OVERSAMPLE = 16;  // table samples per cycle of a level's top harmonic: linear-interpolation images stay below -45 dB
const WT_MAX_SIZE = 2048;  // longest level table (memory); the top level is then still 4x oversampled
const WT_MIN_SIZE = 256;  // shortest level table: low levels hold few but often strong harmonics, so they get extra oversampling
const WT_GEN_SIZE = 4096;  // samples when a frame is drawn in the time domain: harmonics above 512 fold back below -70 dB
const ALIAS_GUARD_HZ = 18000;  // harmonics may pass Nyquist while they fold back above this (inaudible)
const VOCAL_F0 = 110;  // pitch (A2) at which the vowel formants of the VOCAL table sit
const VOCAL_BW_SCALE = 2;  // formant bandwidths widened so neighbouring harmonics blend into a smooth vowel
const SWEEP_TOP = 256;  // SWEEP table: cutoff harmonic of its last frame
const SWEEP_Q = 3;  // SWEEP table: resonance of the swept peak, like a filter at about 2 o'clock
const PULSE_NARROW = 0.2;  // ANALOG table: width of its last (narrow pulse) frame
const PWM_MIN = 0.03;  // PWM table: width of its last frame, a thin buzzy pulse
const SYNC_RATIO_MAX = 6;  // SYNC table: slave/master ratio of its last frame
const WT_CURVE_POINTS = 128;  // display trace resolution
const WT_CURVE_LEVEL = 2;  // mip level drawn on the display (128 harmonics): smooth, no Gibbs ripple
const SUB_LEVEL = 0.9;  // the sub sine sits a little under full scale so OUT + SUB mixed rarely clips
const PITCH_LIMIT = 12;  // pitch volts clamped to ±12 (0.06 Hz .. 1 MHz): far beyond that 2^v overflows to Infinity and the phase turns NaN

/**
 * Pure function. One of the five ANALOG anchor shapes (0 sine, 1 triangle, 2 saw, 3 square, 4 narrow pulse), all in phase with the sine.
 *
 * @example analogShape(2, 0.25) // 0.5 (saw rising through 0 at phase 0)
 * @example analogShape(4, 0.3) // -1 (past the 20 % pulse)
 */
export function analogShape(i, x) {
  return i === 0 ? Math.sin(TWO_PI * x) : i === 1 ? triangleWave(x) : i === 2 ? 2 * ((x + 0.5) % 1) - 1
    : i === 3 ? (x < 0.5 ? 1 : -1) : (x < PULSE_NARROW ? 1 : -1);
}

/**
 * Pure function. ANALOG-table frame t (0..1) at a phase: morphs sine, triangle, saw, square, narrow pulse.
 *
 * @example analogWave(0, 0.25) // 1 (sine peak)
 * @example analogWave(0.75, 0.25) // 1 (square, first half high)
 * @example analogWave(0.75, 0.75) // -1
 */
export function analogWave(t, phase) {
  const u = t * 4, k = Math.min(3, Math.floor(u)), f = u - k;
  return analogShape(k, phase) * (1 - f) + analogShape(k + 1, phase) * f;
}

/**
 * Pure function. PWM-table frame: a pulse whose width narrows from 50 % to PWM_MIN.
 *
 * @example pwmWave(0, 0.4) // 1
 * @example pwmWave(1, 0.4) // -1 (width 3 %)
 */
export function pwmWave(t, phase) { return phase < 0.5 + (PWM_MIN - 0.5) * t ? 1 : -1; }

/**
 * Pure function. SYNC-table frame: a saw hard-synced to the cycle, slave ratio 1 to SYNC_RATIO_MAX.
 *
 * @example syncWave(0, 0.5) // 0 (plain saw)
 * @example syncWave(1, 0.5) // -1 (ratio 6: third slave cycle just restarting)
 */
export function syncWave(t, phase) { const r = 1 + (SYNC_RATIO_MAX - 1) * t; return 2 * ((phase * r) % 1) - 1; }

/**
 * Pure function. DIGITAL-table frame: two-operator FM, modulator ratio stepping 1..16 with a growing index (PPG-style bright metal).
 *
 * @example digitalWave(0, 0.25) // 0.80 (sin(π/2 + 1.5 sin(π/2)) = sin(3.07))
 */
export function digitalWave(t, phase) {
  const k = Math.round(t * (WT_FRAMES - 1)), ratio = 1 + k, index = 1.5 + 0.25 * k;
  return Math.sin(TWO_PI * phase + index * Math.sin(TWO_PI * ratio * phase));
}

// vowel formants (Hz, dB, bandwidth Hz) for a bass voice: a, e, i, o, u (Csound formant table)
const VOWELS = [
  [[600, 0, 60], [1040, -7, 70], [2250, -9, 110], [2450, -9, 120], [2750, -20, 130]],
  [[400, 0, 40], [1620, -12, 80], [2400, -9, 100], [2800, -12, 120], [3100, -18, 120]],
  [[250, 0, 60], [1750, -30, 90], [2600, -16, 100], [3050, -22, 120], [3340, -28, 120]],
  [[400, 0, 40], [750, -11, 80], [2400, -21, 100], [2600, -20, 120], [2900, -40, 120]],
  [[350, 0, 40], [600, -20, 80], [2400, -32, 100], [2675, -28, 120], [2950, -36, 120]],
];

/**
 * Pure function. VOCAL-table harmonic amplitude: a glottal buzz (1/h) through five formants gliding a → e → i → o → u.
 *
 * @example vocalAmp(0, 5) // 0.19 (harmonic 5 = 550 Hz, near the first formant of "a")
 * @example vocalAmp(0, 40) // 0.0001 (4.4 kHz, above every formant)
 */
export function vocalAmp(t, h) {
  const u = t * (VOWELS.length - 1), k = Math.min(VOWELS.length - 2, Math.floor(u)), f = u - k, hz = h * VOCAL_F0;
  let sum = 0;
  for (let j = 0; j < VOWELS[k].length; j++) {
    const A = VOWELS[k][j], B = VOWELS[k + 1][j];
    const centre = A[0] + (B[0] - A[0]) * f, gain = dbToGain(A[1] + (B[1] - A[1]) * f), bw = (A[2] + (B[2] - A[2]) * f) * VOCAL_BW_SCALE;
    const x = (hz - centre) / (bw / 2);
    sum += gain / (1 + x * x);
  }
  return sum / h;
}

/**
 * Pure function. SWEEP-table harmonic amplitude: a saw through a resonant low-pass whose cutoff sweeps harmonic 1 to SWEEP_TOP.
 *
 * @example sweepAmp(1, 1) // 1 (far below the cutoff)
 * @example sweepAmp(1, 256) // 0.0117 (3/256: the resonant peak)
 */
export function sweepAmp(t, h) {
  const cutoff = Math.pow(SWEEP_TOP, t), x = h / cutoff, x2 = x * x;
  return 1 / h / Math.sqrt((1 - x2) * (1 - x2) + x2 / (SWEEP_Q * SWEEP_Q)) / (1 + x2 * x2);
}

/**
 * Pure function. ADDITIVE-table harmonic amplitude: harmonics fade in one by one (frame k holds harmonics 1..k+1), organ-like.
 *
 * @example additiveAmp(0, 2) // 0 (first frame: the fundamental alone)
 * @example additiveAmp(1, 4) // 0.5 (1/√4)
 */
export function additiveAmp(t, h) {
  const count = 1 + t * (WT_FRAMES - 1);
  return h <= count ? 1 / Math.sqrt(h) : h < count + 1 ? (count + 1 - h) / Math.sqrt(h) : 0;
}

const SINE_PHASE = Math.PI / 2;  // spectral phase that makes a harmonic a sine (see frameSpectrum)
const vocalPhases = (() => { const r = new Rng(7); return Float64Array.from({length: WT_TOP_HARMONICS + 1}, () => r.next() * TWO_PI); })();

// the built-in tables: `wave(t, phase)` draws a frame in the time domain, or `amp(t, h)` (+ `phase(h)`) gives its harmonics
const WAVETABLES = [
  {name: "ANALOG", wave: analogWave},
  {name: "VOCAL", amp: vocalAmp, phase: h => vocalPhases[h]},  // fixed random phases: a buzz without a spiky crest
  {name: "SWEEP", amp: sweepAmp, phase: () => -SINE_PHASE},
  {name: "DIGI", wave: digitalWave},
  {name: "PWM", wave: pwmWave},
  {name: "SYNC", wave: syncWave},
  {name: "ADDTV", amp: additiveAmp, phase: () => SINE_PHASE},
];

/**
 * Command (allocates). An empty bank: per table, mip levels of zeroed frames and a `built` flag per frame, plus FFT scratch
 * buffers (one pair per power-of-two size), so frames can later be built without allocating.
 */
function createBank() {
  const tables = WAVETABLES.map(() => ({
    levels: Array.from({length: WT_LEVELS}, (_, l) => { const size = levelSize(WT_TOP_HARMONICS >> l); return {size, data: new Float32Array(WT_FRAMES * size)}; }),
    built: new Uint8Array(WT_FRAMES),
  }));
  const scratch = {};
  for (let size = WT_MIN_SIZE; size <= WT_GEN_SIZE; size <<= 1) scratch[size] = [new Float64Array(size), new Float64Array(size)];
  return {tables, left: WAVETABLES.length * WT_FRAMES, scratch, zr: new Float64Array(WT_TOP_HARMONICS + 1), zi: new Float64Array(WT_TOP_HARMONICS + 1)};
}

/**
 * Command (fills bank.zr and bank.zi). Harmonics 1..WT_TOP_HARMONICS of one frame as complex z_h, where the wave is
 * Re Σ z_h e^(−2πi h n / N): exactly what the forward fft() turns back into samples. Index 0 (DC) stays 0.
 *
 * Args:
 *     table (object): A WAVETABLES entry
 *     t (number): Frame position 0..1
 *     bank (object): From createBank (scratch and output arrays)
 */
function frameSpectrum(table, t, bank) {
  const {zr, zi} = bank;
  if (table.wave) {
    const [re, im] = bank.scratch[WT_GEN_SIZE];
    for (let i = 0; i < WT_GEN_SIZE; i++) { re[i] = table.wave(t, i / WT_GEN_SIZE); im[i] = 0; }
    fft(re, im);
    for (let h = 1; h <= WT_TOP_HARMONICS; h++) { zr[h] = 2 * re[h] / WT_GEN_SIZE; zi[h] = -2 * im[h] / WT_GEN_SIZE; }
  } else {
    for (let h = 1; h <= WT_TOP_HARMONICS; h++) { const a = table.amp(t, h), ph = table.phase(h); zr[h] = a * Math.cos(ph); zi[h] = a * Math.sin(ph); }
  }
}

/**
 * Pure function. Table length for a mip level holding `harmonics` harmonics (a power of two).
 *
 * @example levelSize(512) // 2048
 * @example levelSize(16) // 256
 * @example levelSize(64) // 1024
 */
export function levelSize(harmonics) {
  let size = WT_MIN_SIZE;
  while (size < harmonics * WT_OVERSAMPLE && size < WT_MAX_SIZE) size <<= 1;
  return size;
}

/**
 * Command (writes one frame into the bank, no allocation). Frame k of table ti at every mip level: level l band-limited to
 * WT_TOP_HARMONICS >> l harmonics, all scaled by one gain so the loudest level peaks at 1 (no level jumps between levels).
 */
function buildFrame(bank, ti, k) {
  const {levels, built} = bank.tables[ti], {zr, zi} = bank;
  frameSpectrum(WAVETABLES[ti], k / (WT_FRAMES - 1), bank);
  let peak = 0;
  for (let l = 0; l < WT_LEVELS; l++) {
    const {size, data} = levels[l], harmonics = WT_TOP_HARMONICS >> l, [re, im] = bank.scratch[size];
    re.fill(0); im.fill(0);
    for (let h = 1; h <= harmonics; h++) { re[h] = zr[h]; im[h] = zi[h]; }
    fft(re, im);
    for (let i = 0; i < size; i++) { data[k * size + i] = re[i]; peak = Math.max(peak, Math.abs(re[i])); }
  }
  for (let l = 0; l < WT_LEVELS; l++) { const {size, data} = levels[l]; for (let i = k * size; i < (k + 1) * size; i++) data[i] /= peak; }
  built[k] = 1; bank.left--;
}

/** Command. Builds the next missing frame, from table `preferred` first (the one playing), else from the first unfinished table. */
function buildNextFrame(bank, preferred) {
  for (let pass = 0; pass <= WAVETABLES.length; pass++) {
    const ti = pass === 0 ? preferred : pass - 1, k = bank.tables[ti].built.indexOf(0);
    if (k >= 0) { buildFrame(bank, ti, k); return; }
  }
}

let wavetableBank = null;  // shared by every wavetable instance in this worklet (or Node process)

/**
 * Command (creates the bank on first call). The bank, with table 0 complete. The other tables are filled one frame per
 * audio block by the playing instances (about 0.3 s for all), so adding the module never stalls the audio thread.
 */
function getWavetableBank() {
  if (!wavetableBank) { wavetableBank = createBank(); for (let k = 0; k < WT_FRAMES; k++) buildFrame(wavetableBank, 0, k); }
  return wavetableBank;
}

/**
 * Pure function. Reads a level at a phase, morphing frames f0 and f0 + 1 by ff (linear interpolation in both).
 *
 * @example readLevel(level, 0, 0, 0.25) // 1 for a table whose first frame is a sine
 */
function readLevel(level, f0, ff, phase) {
  const {size, data} = level, pos = phase * size, i = pos | 0, fr = pos - i, j = (i + 1) & (size - 1);
  const a = f0 * size, b = a + size;
  const v0 = data[a + i] + (data[a + j] - data[a + i]) * fr, v1 = data[b + i] + (data[b + j] - data[b + i]) * fr;
  return v0 + (v1 - v0) * ff;
}

class WavetableDsp {
  constructor(sampleRate) {
    this.sr = sampleRate; this.bank = getWavetableBank();
    const nyquist = sampleRate / 2, usable = Math.max(nyquist, sampleRate - ALIAS_GUARD_HZ);  // harmonics up to `usable` fold above the guard
    this.levelOffset = Math.log2(C4_HZ * WT_TOP_HARMONICS / usable);  // + pitch volts = mip level whose top harmonic sits at `usable`
    this.fade = Math.log2(usable / nyquist);  // octaves over which a level fades out as its top harmonic climbs from Nyquist to `usable`
    this.phase = 0; this.subPhase = 0; this.lastSync = 0; this.position = 0;
  }
  process(n, inp, out, p, ctx) {
    const {voct, fm, pos, sync} = inp, {out: o, sub} = out, bank = this.bank;
    if (bank.left) buildNextFrame(bank, p.table);
    const levels = bank.tables[p.table].levels, top = WT_LEVELS - 1, syncOn = ctx.connected.sync, fade = this.fade;
    const base = p.oct + (p.freq + p.fine / 100) / 12;
    let position = 0;
    for (let i = 0; i < n; i++) {
      const volts = clamp(base + voct[i] + fm[i] * p.fm * EXP_FM_OCTAVES, -PITCH_LIMIT, PITCH_LIMIT), inc = voltToHz(volts) / this.sr;
      if (syncOn) { const s = sync[i]; if (this.lastSync <= 0 && s > 0) { this.phase = 0; this.subPhase = 0; } this.lastSync = s; }
      position = clamp(p.pos + pos[i] * p.pcv, 0, 1) * (WT_FRAMES - 1);  // clamped: the frame index must stay inside the table
      const f0 = Math.min(position | 0, WT_FRAMES - 2), ff = position - f0, phase = this.phase;
      // brightest level whose harmonics fold back above the guard; it fades into the next level while its top harmonic is past Nyquist
      const lvl = volts + this.levelOffset, l1 = Math.max(0, Math.ceil(lvl));
      let v;
      if (l1 >= top) v = readLevel(levels[top], f0, ff, phase);
      else {
        const w = fade > 0 ? Math.min(1, (l1 - lvl) / fade) : 1;
        v = readLevel(levels[l1], f0, ff, phase);
        if (w < 1) v = v * w + readLevel(levels[l1 + 1], f0, ff, phase) * (1 - w);
      }
      o[i] = v;
      sub[i] = SUB_LEVEL * Math.sin(TWO_PI * this.subPhase);
      this.phase += inc; this.phase -= Math.floor(this.phase);
      this.subPhase += inc / 2; this.subPhase -= Math.floor(this.subPhase);
    }
    this.position = position;
  }
  ui(p) {
    const level = this.bank.tables[p.table].levels[WT_CURVE_LEVEL], f0 = Math.min(this.position | 0, WT_FRAMES - 2), ff = this.position - f0;
    const points = new Float32Array(WT_CURVE_POINTS);
    for (let k = 0; k < WT_CURVE_POINTS; k++) points[k] = clamp(0.5 + 0.5 * readLevel(level, f0, ff, k / WT_CURVE_POINTS), 0, 1);
    return {curve: {points, cursor: -1}};
  }
}

// ---------------------------------------------------------------- Noise

const NOISE_RMS = 0.2;  // every colour is scaled to this RMS (-14 dBFS): loud enough to use, pink and brown peaks stay under 1
const WHITE_RMS = 1 / Math.sqrt(3);  // RMS of uniform noise in [-1, 1)
const PINK_RMS = 1.772;  // measured RMS of the raw Kellet pink filter fed with uniform white (48 kHz, 20 s)
const BROWN_LEAK = 0.998;  // brown integrator leak: -6 dB/oct down to ~15 Hz, no DC wander
const BROWN_RMS = 0.01843;  // measured RMS of the raw leaky integrator (48 kHz, 20 s)
const BLUE_RMS = 1.046;  // measured RMS of the raw first difference of pink (48 kHz, 20 s)
const VIOLET_RMS = 0.816;  // RMS of the first difference of uniform white: √2 · WHITE_RMS
const CRACK_DECAY_SECONDS = 0.0004;  // each crackle is a short click, like dust on vinyl
const CRACK_MIN_AMP = 0.2;  // crackles vary from faint ticks to full pops
const NOISE_FFT = 1024;  // display analysis window
const NOISE_BARS = 32;  // spectrum display bars
const NOISE_LOW_HZ = 30;  // spectrum display range (log spaced)
const NOISE_HIGH_HZ = 18000;
const NOISE_DB_FLOOR = -50;  // display: bar power at the floor; white at NOISE_RMS sits near the middle
const NOISE_DB_RANGE = 50;
const NOISE_BAR_SMOOTH = 0.3;  // display bars glide between frames so the noisy spectrum reads steadily

/**
 * Pure function. Crossfade weights over the five colours [brown, pink, white, blue, violet] for COLOR -1..1.
 *
 * @example colorWeights(0) // [0, 0, 1, 0, 0] (white)
 * @example colorWeights(-0.75) // [0.5, 0.5, 0, 0, 0] (between brown and pink)
 */
export function colorWeights(c) {
  const u = (clamp(c, -1, 1) + 1) * 2, k = Math.min(3, Math.floor(u)), f = u - k, w = [0, 0, 0, 0, 0];
  w[k] = 1 - f; w[k + 1] = f;
  return w;
}

class NoiseDsp {
  constructor(sampleRate) {
    this.sr = sampleRate; this.rng = new Rng();
    this.b = new Float64Array(7); this.brown = 0; this.lastPink = 0; this.lastWhite = 0; this.crack = 0;
    this.crackDecay = Math.exp(-1 / (CRACK_DECAY_SECONDS * sampleRate));
    this.ring = new Float32Array(NOISE_FFT); this.ringPos = 0;
    this.re = new Float32Array(NOISE_FFT); this.im = new Float32Array(NOISE_FFT); this.bars = new Float32Array(NOISE_BARS);
  }
  process(n, inp, out, p, ctx) {
    const {white, pink, brown, blue, crack, color} = out, b = this.b, rng = this.rng, g = p.level * NOISE_RMS;
    const colorIn = inp.cv, cvOn = ctx.connected.cv, crackChance = p.dens / this.sr;
    let w = colorWeights(p.color);
    for (let i = 0; i < n; i++) {
      const x = rng.bipolar();
      // Paul Kellet's refined pink filter (-3 dB/oct within ±0.05 dB above 9 Hz)
      b[0] = 0.99886 * b[0] + x * 0.0555179; b[1] = 0.99332 * b[1] + x * 0.0750759; b[2] = 0.96900 * b[2] + x * 0.1538520;
      b[3] = 0.86650 * b[3] + x * 0.3104856; b[4] = 0.55000 * b[4] + x * 0.5329522; b[5] = -0.7616 * b[5] - x * 0.0168980;
      const pk = b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + x * 0.5362; b[6] = x * 0.115926;
      this.brown = this.brown * BROWN_LEAK + x * (1 - BROWN_LEAK);
      const vW = x / WHITE_RMS, vP = pk / PINK_RMS, vBr = this.brown / BROWN_RMS, vBl = (pk - this.lastPink) / BLUE_RMS, vV = (x - this.lastWhite) / VIOLET_RMS;
      this.lastPink = pk; this.lastWhite = x;
      white[i] = g * vW; pink[i] = g * vP; brown[i] = g * vBr; blue[i] = g * vBl;
      if (rng.next() < crackChance) this.crack += (rng.next() < 0.5 ? -1 : 1) * (CRACK_MIN_AMP + (1 - CRACK_MIN_AMP) * rng.next());
      this.crack *= this.crackDecay;
      crack[i] = p.level * clamp(this.crack, -1, 1);
      if (cvOn && (i & 31) === 0) w = colorWeights(p.color + colorIn[i]);  // CV re-weights every 32 samples: smooth enough, cheap
      const c = g * (w[0] * vBr + w[1] * vP + w[2] * vW + w[3] * vBl + w[4] * vV);
      color[i] = c;
      this.ring[this.ringPos] = c; this.ringPos = (this.ringPos + 1) & (NOISE_FFT - 1);
    }
  }
  ui() {
    const {re, im, ring, bars} = this, N = NOISE_FFT;
    for (let i = 0; i < N; i++) { re[i] = ring[(this.ringPos + i) & (N - 1)] * (0.5 - 0.5 * Math.cos(TWO_PI * i / N)); im[i] = 0; }
    fft(re, im);
    const binHz = this.sr / N, ratio = NOISE_HIGH_HZ / NOISE_LOW_HZ;
    for (let k = 0; k < NOISE_BARS; k++) {
      const lo = Math.max(1, Math.floor(NOISE_LOW_HZ * Math.pow(ratio, k / NOISE_BARS) / binHz));
      const hi = Math.max(lo + 1, Math.floor(NOISE_LOW_HZ * Math.pow(ratio, (k + 1) / NOISE_BARS) / binHz));
      let power = 0;
      for (let j = lo; j < hi; j++) power += re[j] * re[j] + im[j] * im[j];
      const db = 10 * Math.log10(power / (hi - lo) / N + 1e-12);
      bars[k] += (clamp((db - NOISE_DB_FLOOR) / NOISE_DB_RANGE, 0, 1) - bars[k]) * NOISE_BAR_SMOOTH;
    }
    return {spectrum: bars.slice()};
  }
}

const semis = v => `${v >= 0 ? "+" : ""}${v.toFixed(2)} st`;
const pct = v => `${Math.round(v * 100)} %`;
const tableNames = WAVETABLES.map(t => t.name);

export const SOURCES = [
  {
    type: "vco", name: "VCO", title: "Analog oscillator", info: "Four waves at once, FM, pulse width and hard sync", category: "Sources", w: 4,
    params: [
      {id: "oct", label: "OCT", kind: "knob", at: [0, 0], min: -4, max: 4, def: 0, step: 1, bipolar: true, format: v => `${v >= 0 ? "+" : ""}${v} oct`},
      {id: "freq", label: "FREQ", kind: "knob", size: 2, at: [1, 0], min: -12, max: 12, def: 0, bipolar: true, format: semis},
      {id: "fine", label: "FINE", kind: "knob", at: [3, 0], min: -50, max: 50, def: 0, bipolar: true, unit: "ct"},
      {id: "pw", label: "PW", kind: "knob", at: [0, 1], min: 0.05, max: 0.95, def: 0.5, format: v => `${Math.round(v * 100)} %`},
      {id: "fm", label: "FM", kind: "knob", at: [3, 1], min: -1, max: 1, def: 0, bipolar: true, format: v => `${Math.round(v * 100)} %`},
      {id: "fmode", label: "FM", kind: "choice", at: [0, 4], w: 2, options: ["EXP FM", "LIN FM"], def: 0},
      {id: "pwm", label: "PWM", kind: "knob", at: [2, 4], min: -1, max: 1, def: 0, bipolar: true, format: v => `${Math.round(v * 100)} %`},
      {id: "drift", label: "DRIFT", kind: "knob", at: [3, 4], min: 0, max: 1, def: 0, format: v => `${Math.round(v * 100)} %`},
    ],
    inputs: [
      {id: "voct", label: "V/OCT", at: [0, 5]}, {id: "fm", label: "FM", at: [1, 5]},
      {id: "sync", label: "SYNC", at: [2, 5]}, {id: "pwm", label: "PWM", at: [3, 5]},
    ],
    outputs: [
      {id: "sin", label: "SIN", at: [0, 6]}, {id: "tri", label: "TRI", at: [1, 6]},
      {id: "saw", label: "SAW", at: [2, 6]}, {id: "sqr", label: "SQR", at: [3, 6]},
    ],
    displays: [{kind: "scope", at: [0, 2], w: 4, h: 2}],
    dsp: VcoDsp,
  },
  {
    type: "wavetable", name: "WAVE", title: "Wavetable oscillator", info: "Seven morphing tables, alias-free at any pitch, with a sub", category: "Sources", w: 4,
    params: [
      {id: "freq", label: "FREQ", kind: "knob", size: 2, at: [0, 0], min: -12, max: 12, def: 0, bipolar: true, format: semis},
      {id: "pos", label: "POS", kind: "knob", size: 2, at: [2, 0], min: 0, max: 1, def: 0, format: v => `frame ${(1 + v * (WT_FRAMES - 1)).toFixed(1)}`},
      {id: "oct", label: "OCT", kind: "knob", at: [0, 4], min: -4, max: 4, def: -1, step: 1, bipolar: true, format: v => `${v >= 0 ? "+" : ""}${v} oct`},
      {id: "fine", label: "FINE", kind: "knob", at: [1, 4], min: -50, max: 50, def: 0, bipolar: true, unit: "ct"},
      {id: "pcv", label: "POS CV", kind: "knob", at: [2, 4], min: -1, max: 1, def: 0.5, bipolar: true, format: pct},
      {id: "fm", label: "FM", kind: "knob", at: [3, 4], min: -1, max: 1, def: 0, bipolar: true, format: pct},
      {id: "table", label: "TABLE", kind: "choice", at: [0, 6], w: 2, options: tableNames, def: 0},
    ],
    inputs: [
      {id: "voct", label: "V/OCT", at: [0, 5]}, {id: "fm", label: "FM", at: [1, 5]},
      {id: "pos", label: "POS", at: [2, 5]}, {id: "sync", label: "SYNC", at: [3, 5]},
    ],
    outputs: [{id: "out", label: "OUT", at: [2, 6]}, {id: "sub", label: "SUB", at: [3, 6]}],
    displays: [{kind: "curve", at: [0, 2], w: 4, h: 2}],
    dsp: WavetableDsp,
  },
  {
    type: "noise", name: "NOISE", title: "Noise source", info: "White, pink, brown, blue, vinyl crackle and a colour sweep", category: "Sources", w: 2,
    params: [
      {id: "level", label: "LEVEL", kind: "knob", at: [0, 2], min: 0, max: 1, def: 1, format: pct},
      {id: "color", label: "COLOR", kind: "knob", at: [1, 2], min: -1, max: 1, def: -0.5, bipolar: true,
        format: v => ["brown", "pink", "white", "blue", "violet"][Math.round((v + 1) * 2)]},
      {id: "dens", label: "DENS", kind: "knob", at: [0, 3], min: 0.5, max: 2000, def: 8, curve: "exp", format: v => `${v < 10 ? v.toFixed(1) : Math.round(v)} /s`},
    ],
    inputs: [{id: "cv", label: "COLOR", at: [1, 3]}],
    outputs: [
      {id: "white", label: "WHITE", at: [0, 4]}, {id: "pink", label: "PINK", at: [1, 4]},
      {id: "brown", label: "BROWN", at: [0, 5]}, {id: "blue", label: "BLUE", at: [1, 5]},
      {id: "crack", label: "CRACK", at: [0, 6]}, {id: "color", label: "COLOR", at: [1, 6]},
    ],
    displays: [{kind: "spectrum", at: [0, 0], w: 2, h: 2}],
    dsp: NoiseDsp,
  },
];

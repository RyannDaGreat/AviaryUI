/**
 * Shared DSP helpers for module DSP classes. Runs in the AudioWorklet and in Node (offline tests), so no DOM.
 *
 * Signal conventions (every module follows them):
 *   audio      ±1 nominal (peaks near 1)
 *   pitch      1 V/oct, 0 V = C4 (261.63 Hz)
 *   gate       0 or 1; high when ≥ GATE_HIGH (Schmitt trigger with hysteresis)
 *   trigger    a gate that is high for TRIGGER_SECONDS
 *   modulation unipolar 0..1 (envelopes) or bipolar ±1 (LFO, random)
 */

export const C4_HZ = 261.6256;
export const GATE_HIGH = 0.6;  // rising threshold; GATE_LOW is the falling one, so a noisy edge counts once
export const GATE_LOW = 0.4;
export const TRIGGER_SECONDS = 0.002;  // long enough for any edge detector, short enough to retrigger at audio-ish rates
export const TWO_PI = 2 * Math.PI;

/**
 * Pure function. Pitch in volts (1 V/oct, 0 V = C4) to frequency in Hz.
 *
 * @example voltToHz(0) // 261.6256
 * @example voltToHz(1) // 523.2512 (C5)
 * @example voltToHz(-0.75) // 155.56 (D#3)
 */
export function voltToHz(volts) {
  return C4_HZ * Math.pow(2, volts);
}

/**
 * Pure function. MIDI note number to pitch volts (60 = C4 = 0 V).
 *
 * @example midiToVolt(60) // 0
 * @example midiToVolt(69) // 0.75 (A4)
 */
export function midiToVolt(note) {
  return (note - 60) / 12;
}

/**
 * Pure function. Clamp x to [lo, hi].
 *
 * @example clamp(5, 0, 1) // 1
 * @example clamp(-2, -1, 1) // -1
 */
export function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

/**
 * Pure function. Smooth saturation, a cheap tanh (rational Padé approximant), exact limit ±1.
 *
 * @example softClip(0) // 0
 * @example softClip(0.5) // 0.4658 (tanh(0.5) = 0.4621)
 * @example softClip(10) // 1
 */
export function softClip(x) {
  if (x > 3) return 1;
  if (x < -3) return -1;
  const x2 = x * x;
  return x * (27 + x2) / (27 + 9 * x2);
}

/**
 * Pure function. PolyBLEP residual that removes the aliasing of a unit step at phase 0 of a [0, 1) phase.
 *
 * Args:
 *     t (number): Phase in [0, 1)
 *     dt (number): Phase increment per sample (frequency / sampleRate)
 *
 * @example polyBlep(0.5, 0.01) // 0 (far from the step)
 * @example polyBlep(0.005, 0.01) // -0.25 (just after the step)
 */
export function polyBlep(t, dt) {
  if (t < dt) { const x = t / dt; return x + x - x * x - 1; }
  if (t > 1 - dt) { const x = (t - 1) / dt; return x * x + x + x + 1; }
  return 0;
}

/**
 * Pure function. Equal-power stereo gains for a pan position.
 *
 * @example panGains(0) // [0.7071, 0.7071]
 * @example panGains(-1) // [1, 0]
 */
export function panGains(pan) {
  const angle = (clamp(pan, -1, 1) + 1) * Math.PI / 4;
  return [Math.cos(angle), Math.sin(angle)];
}

/**
 * Pure function. Gain in decibels to linear amplitude.
 *
 * @example dbToGain(0) // 1
 * @example dbToGain(-6) // 0.501
 */
export function dbToGain(db) {
  return Math.pow(10, db / 20);
}

/**
 * Near-pure function (mutates its own state). Schmitt-trigger edge detector for gate and clock inputs.
 *
 * @example const t = new Trigger(); [t.process(0), t.process(1), t.process(1), t.process(0)] // [false, true, false, false]
 */
export class Trigger {
  constructor() { this.high = false; }
  /** Near-pure function (updates the latch). Returns true on a rising edge. */
  process(x) {
    if (this.high) { if (x < GATE_LOW) this.high = false; return false; }
    if (x >= GATE_HIGH) { this.high = true; return true; }
    return false;
  }
}

/**
 * Near-pure function (mutates its own countdown). Makes fixed-length trigger pulses.
 *
 * @example const p = new PulseGen(48000); p.fire(); p.process() // 1, and 0 after TRIGGER_SECONDS
 */
export class PulseGen {
  constructor(sampleRate, seconds = TRIGGER_SECONDS) { this.length = Math.max(1, Math.round(sampleRate * seconds)); this.left = 0; }
  /** Command. Start a pulse. */
  fire() { this.left = this.length; }
  /** Near-pure function (counts down). Returns 1 while the pulse lasts, else 0. */
  process() { if (this.left > 0) { this.left--; return 1; } return 0; }
}

/**
 * Near-pure function (mutates its state). One-pole low-pass smoother.
 *
 * @example const s = new OnePole(); s.setTime(0.01, 48000); s.process(1) // 0.0021, approaching 1
 */
export class OnePole {
  constructor() { this.y = 0; this.k = 1; }
  /** Command. Time constant in seconds. */
  setTime(seconds, sampleRate) { this.k = seconds <= 0 ? 1 : 1 - Math.exp(-1 / (seconds * sampleRate)); }
  /** Command. Cutoff in Hz. */
  setCutoff(hz, sampleRate) { this.k = 1 - Math.exp(-TWO_PI * hz / sampleRate); }
  /** Near-pure function (updates y). */
  process(x) { this.y += (x - this.y) * this.k; return this.y; }
}

/**
 * Near-pure function (mutates its integrators). Zero-delay-feedback state-variable filter (Simper/Cytomic TPT form):
 * stable under fast modulation and at any resonance. After process(): this.lp, this.bp, this.hp, this.notch.
 *
 * Args (set):
 *     hz (number): Cutoff, clamped below Nyquist
 *     q (number): Resonance as Q (0.5 = soft, 20 = ringing)
 *
 * @example const f = new SVF(48000); f.set(1000, 0.707); f.process(1); f.lp // 0.0168
 */
export class SVF {
  constructor(sampleRate) { this.sr = sampleRate; this.ic1 = 0; this.ic2 = 0; this.lp = 0; this.bp = 0; this.hp = 0; this.notch = 0; this.set(1000, 0.707); }
  /** Command. Cutoff (Hz) and Q. */
  set(hz, q) {
    const g = Math.tan(Math.PI * clamp(hz, 5, this.sr * 0.49) / this.sr);
    const k = 1 / Math.max(q, 0.05);
    this.k = k;
    this.a1 = 1 / (1 + g * (g + k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }
  /** Near-pure function (updates integrators). Filters one sample; returns the low-pass output. */
  process(x) {
    const v3 = x - this.ic2;
    const v1 = this.a1 * this.ic1 + this.a2 * v3;
    const v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    this.lp = v2; this.bp = v1; this.hp = x - this.k * v1 - v2; this.notch = this.lp + this.hp;
    return v2;
  }
  /** Command. Clear the integrators (after an instability). */
  reset() { this.ic1 = this.ic2 = 0; }
}

/**
 * Near-pure function (mutates its buffer). Delay line with fractional (cubic Hermite) reads.
 *
 * @example const d = new DelayLine(1024); d.write(1); d.read(1) // 1 (the sample written one step ago)
 */
export class DelayLine {
  constructor(length) {
    let size = 1;
    while (size < length + 4) size <<= 1;  // power of two, so the index wraps with a mask
    this.buf = new Float32Array(size); this.mask = size - 1; this.pos = 0;
  }
  /** Command. Append one sample. */
  write(x) { this.pos = (this.pos + 1) & this.mask; this.buf[this.pos] = x; }
  /** Query. Sample written `delay` samples ago (fractional; 1 = the last one written). */
  read(delay) {
    const d = clamp(delay, 1, this.mask - 3);
    const i = Math.floor(d), f = d - i, b = this.buf, m = this.mask, p = this.pos;
    const xm1 = b[(p - i + 1) & m], x0 = b[(p - i) & m], x1 = b[(p - i - 1) & m], x2 = b[(p - i - 2) & m];
    const c1 = 0.5 * (x1 - xm1), c2 = xm1 - 2.5 * x0 + 2 * x1 - 0.5 * x2, c3 = 0.5 * (x2 - xm1) + 1.5 * (x0 - x1);
    return ((c3 * f + c2) * f + c1) * f + x0;
  }
  /** Command. Silence the line. */
  clear() { this.buf.fill(0); }
}

/**
 * Near-pure function (advances its state). Small fast seedable random generator (xorshift32), uniform in [0, 1).
 *
 * @example const r = new Rng(1); r.next() // 0.0000627 (same every run for seed 1)
 */
export class Rng {
  constructor(seed = (Math.random() * 0xffffffff) >>> 0) { this.s = seed >>> 0 || 1; }
  /** Near-pure function (advances the seed). Uniform in [0, 1). */
  next() { let s = this.s; s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; this.s = s >>> 0; return this.s / 4294967296; }
  /** Near-pure function (advances the seed). Uniform in [-1, 1). */
  bipolar() { return this.next() * 2 - 1; }
}

/**
 * Command (mutates re and im in place). Radix-2 complex FFT; length must be a power of two.
 *
 * @example const re = new Float32Array([1,0,0,0]), im = new Float32Array(4); fft(re, im); re // [1,1,1,1]
 */
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -TWO_PI / len, wr = Math.cos(ang), wi = Math.sin(ang), half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k, b = a + half;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

/**
 * Near-pure function (mutates its ring). Keeps recent samples of a signal for a scope display (push every k-th sample to stretch time), triggered on a
 * rising zero crossing so a periodic wave stands still.
 *
 * @example const s = new ScopeBuffer(256); for (let i = 0; i < 1000; i++) s.push(Math.sin(i / 10)); s.snapshot().length // 256
 */
export class ScopeBuffer {
  constructor(length) { this.length = length; this.ring = new Float32Array(length * 4); this.pos = 0; }
  /** Command. Add one sample. */
  push(x) { this.ring[this.pos] = x; this.pos = (this.pos + 1) % this.ring.length; }
  /** Query. The newest `length` samples, starting at the latest rising zero crossing that leaves a full window. */
  snapshot() {
    const r = this.ring, n = r.length, span = this.length, out = new Float32Array(this.length);
    let start = (this.pos - span + n) % n;
    for (let back = 1; back < n - span; back++) {  // search older samples for a rising crossing
      const i = (this.pos - span - back + n) % n, prev = (i - 1 + n) % n;
      if (r[prev] < 0 && r[i] >= 0) { start = i; break; }
    }
    for (let k = 0; k < this.length; k++) out[k] = r[(start + k) % n];
    return out;
  }
}

export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];  // pitch classes, sharps only

/**
 * Pure function. Note name with octave for a pitch in semitones from C4 (0 = C4 = 0 V), rounded to the nearest semitone.
 *
 * @example noteName(0) // "C4"
 * @example noteName(15) // "D#5"
 * @example noteName(-1) // "B3"
 */
export function noteName(semis) {
  const k = Math.round(semis);
  return NOTE_NAMES[((k % 12) + 12) % 12] + (4 + Math.floor(k / 12));
}

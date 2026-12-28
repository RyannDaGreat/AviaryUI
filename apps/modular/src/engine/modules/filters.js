/** Module definitions: filters and amplifiers (see ../registry.js for the format). */
import {clamp, softClip, dbToGain} from "../dsp.js";

// ---- VCF ----
const CUTOFF_MIN_HZ = 5;  // below this the filter is shut anyway; keeps tan() away from 0 under deep negative CV
const CUTOFF_MAX_RATIO = 0.45;  // highest cutoff as a fraction of the sample rate: tan() blows up at Nyquist (0.5)
const CV_OCTAVES = 5;  // cutoff CV depth at full amount: 1 V (an envelope peak) sweeps five octaves
const DRIVE_MAX_DB = 24;  // input gain at full DRIVE: deep saturation, still a filter and not a fuzz
const DRIVE_MAKEUP = 1.2;  // output trim per unit of DRIVE so cranking it saturates rather than just gets louder
const LADDER_K_SELF = 4;  // feedback where a 4-pole ladder starts to self-oscillate
const LADDER_ONSET = 0.92;  // RES setting where it starts: the top 8 % of the knob is the oscillator range
const LADDER_K_MAX = 5.2;  // feedback at full RES: well past 4, so the self-oscillation is strong and steady
const LADDER_COMP = 0.5;  // passband compensation: gain 1 + 0.5 k keeps the bass that resonance takes away, not all of it
const LADDER_IN = 0.5;  // level into the tanh: a ±1 input is warm, not crushed; outputs are scaled back by 1 / LADDER_IN
const SVF_K_OPEN = Math.SQRT2;  // 12 dB damping at RES 0: Butterworth, flat and unresonant
const SVF_K_SELF = 0.03;  // negative damping at full RES so the 12 dB filter self-oscillates (the state limiter bounds it)
const SVF_RES_CURVE = 1.5;  // spreads resonance evenly over the knob: most of the travel is musical, the top end rings
const SVF_IN = 0.5;  // level into the 12 dB drive stage and state limiter, same headroom idea as LADDER_IN
const SVF_E0 = 0.08;  // band-pass power (internal level) above which resonance backs off: sets the self-oscillation level
const SVF_NL = 4;  // how hard resonance backs off above SVF_E0: firm enough to hold the level steady at any cutoff
const SVF_ENV_SECONDS = 0.04;  // resonance envelope time: smooth over several cycles of a low note, so the level does not wobble
const SVF_LIMIT = 3;  // integrator state safety ceiling: never reached in normal use, bounds audio-rate cutoff abuse
const SVF_RES_TRIM = 1;  // 12 dB output gain 1 / (1 + RES): the resonant peak grows, the overall level stays put
const DC_BLOCK_HZ = 3;  // output DC blocker: a driven filter fed a ramp-shaped wave makes a small offset; below any note
const ANTI_DENORMAL = 1e-18;  // tiny DC in the feedback loops so decaying states never reach denormal floats
const CURVE_POINTS = 64;  // response display resolution
const CURVE_LO_HZ = 20, CURVE_HI_HZ = 20000;  // response display frequency span (audible range)
const CURVE_DB_LO = -36, CURVE_DB_HI = 18;  // response display range: 36 dB of stopband, room for a resonant peak

// ---- VCA ----
const VCA_EXP_CURVE = 6.9;  // EXP response: about 60 dB from top to bottom of the CV range, like an analog exponential VCA
const VCA_SMOOTH_SECONDS = 0.0008;  // gain smoothing: removes clicks from square gates, keeps envelope attacks snappy
const METER_FALL_SECONDS = 0.3;  // meter peak decay: readable, still lively

/**
 * Pure function. Frequency readout for a cutoff knob.
 *
 * @example formatHz(440) // "440 Hz"
 * @example formatHz(1250) // "1.25 kHz"
 */
export function formatHz(hz) {
  if (hz >= 1000) return `${(hz / 1000).toFixed(hz >= 10000 ? 1 : 2)} kHz`;
  return `${hz.toFixed(hz < 100 ? 1 : 0)} Hz`;
}

/**
 * Pure function. Percent readout for a 0..1 (or ±1) knob.
 *
 * @example formatPct(0.25) // "25 %"
 * @example formatPct(-1) // "-100 %"
 */
export function formatPct(v) { return `${Math.round(v * 100)} %`; }

/**
 * Pure function. Ladder feedback amount k for a RES setting (0..1).
 *
 * Linear up to the self-oscillation onset, then steeper so the top of the knob gives a strong, steady tone.
 *
 * @example ladderK(0.46) // 2 (half way to oscillation)
 * @example ladderK(0.92) // 4 (onset)
 * @example ladderK(1) // 5.2 (self-oscillating)
 */
export function ladderK(res) {
  const r = clamp(res, 0, 1);
  if (r <= LADDER_ONSET) return LADDER_K_SELF * r / LADDER_ONSET;
  return LADDER_K_SELF + (LADDER_K_MAX - LADDER_K_SELF) * (r - LADDER_ONSET) / (1 - LADDER_ONSET);
}

/**
 * Pure function. 12 dB state-variable damping k (= 1/Q) for a RES setting (0..1); negative at the top so it self-oscillates.
 *
 * @example svfK(0) // 1.414 (Butterworth)
 * @example svfK(0.8) // 0.1025 (Q about 10)
 * @example svfK(1) // -0.03
 */
export function svfK(res) {
  const r = clamp(res, 0, 1);
  return SVF_K_OPEN * Math.pow(1 - r, SVF_RES_CURVE) - SVF_K_SELF * r;
}

/**
 * Pure function. Magnitude in dB of the filter's low-pass response at `ratio` = frequency / cutoff (analog prototype).
 *
 * Args:
 *     ratio (number): Frequency over cutoff
 *     ladder (boolean): 24 dB ladder (true) or 12 dB state-variable (false)
 *     res (number): RES setting 0..1
 *
 * @example lowpassDb(0.01, false, 0) // 0 (passband)
 * @example lowpassDb(10, false, 0) // -40 (12 dB per octave: one decade above the cutoff is -40 dB)
 * @example lowpassDb(1, true, 0) // -12.04 (four poles at -3 dB each)
 */
export function lowpassDb(ratio, ladder, res) {
  if (!ladder) {
    const k = Math.max(svfK(res), 0.01), w2 = ratio * ratio;  // floor: the display shows a tall peak, not infinity
    return -10 * Math.log10((1 - w2) * (1 - w2) + k * k * w2);
  }
  // (1 + jw)^4 by repeated complex multiplication; H = c / ((1 + jw)^4 + k)
  let re = 1, im = 0;
  for (let i = 0; i < 4; i++) { const r = re - im * ratio; im = re * ratio + im; re = r; }
  const k = ladderK(res), c = 1 + LADDER_COMP * k;
  return 20 * Math.log10(c / Math.hypot(re + k, im));
}

/**
 * Near-pure function (mutates its integrators). Resonant 12 dB state-variable filter (Simper/Cytomic TPT form) whose
 * band-pass integrator is soft-limited, so it can self-oscillate (negative damping) at a bounded, analog-like level.
 * After process(): this.lp, this.bp, this.hp.
 *
 * @example const f = new LimitedSvf(48000); f.set(0.0655, 1.414); f.process(0.5); f.lp // 0.0021
 */
class LimitedSvf {
  constructor(sampleRate) {
    this.ic1 = 0; this.ic2 = 0; this.lp = 0; this.bp = 0; this.hp = 0; this.env = 0;
    this.envK = 1 - Math.exp(-1 / (SVF_ENV_SECONDS * sampleRate));
    this.set(0.1, SVF_K_OPEN);
  }
  /** Command. g = tan(pi * cutoff / sampleRate), k = damping (1/Q, may be slightly negative). */
  set(g, k) { this.g = g; this.fb = SVF_K_OPEN - k; }
  /** Near-pure function (updates integrators and the resonance envelope). Filters one sample. */
  process(x) {
    // the resonance (the damping removed below Butterworth) backs off once the band-pass level passes SVF_E0
    const k = SVF_K_OPEN - this.fb / (1 + SVF_NL * Math.max(0, this.env - SVF_E0));
    const g = this.g, a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
    const v3 = x - this.ic2;
    const v1 = a1 * this.ic1 + a2 * v3;
    const v2 = this.ic2 + a2 * this.ic1 + a3 * v3;
    this.ic1 = SVF_LIMIT * softClip((2 * v1 - this.ic1) / SVF_LIMIT);
    this.ic2 = 2 * v2 - this.ic2;
    this.env += (v1 * v1 - this.env) * this.envK;
    this.lp = v2; this.bp = v1; this.hp = x - k * v1 - v2;
  }
}

/**
 * Near-pure function (mutates its four stages). Zero-delay-feedback 4-pole transistor ladder (Zavalishin TPT form) with
 * tanh saturation on the driven input node, so it stays bounded while self-oscillating. Gives 24 dB LP, and BP and HP
 * from Oberheim-Xpander-style mixes of the stage outputs. After process(): this.lp, this.bp, this.hp.
 *
 * @example const f = new Ladder(); f.set(0.0655, 0); f.process(0.5); f.lp // 0.0000 (four poles: the step rises slowly)
 */
class Ladder {
  constructor() { this.s1 = 0; this.s2 = 0; this.s3 = 0; this.s4 = 0; this.lp = 0; this.bp = 0; this.hp = 0; this.set(0.1, 0); }
  /** Command. g = tan(pi * cutoff / sampleRate), k = feedback (0..4.15). */
  set(g, k) {
    const G = g / (1 + g);
    this.G = G; this.k = k; this.G4 = G * G * G * G; this.c = 1 + LADDER_COMP * k;
  }
  /** Near-pure function (updates stages). Filters one sample (internal level: |x| around LADDER_IN). */
  process(x) {
    const G = this.G, H = 1 - G, k = this.k;
    const sigma = H * (G * (G * (G * this.s1 + this.s2) + this.s3) + this.s4);  // what y4 would be with u = 0
    const u = Math.tanh((x * this.c - k * sigma) / (1 + k * this.G4) + ANTI_DENORMAL);
    let v = G * (u - this.s1); const y1 = v + this.s1; this.s1 = y1 + v;
    v = G * (y1 - this.s2); const y2 = v + this.s2; this.s2 = y2 + v;
    v = G * (y2 - this.s3); const y3 = v + this.s3; this.s3 = y3 + v;
    v = G * (y3 - this.s4); const y4 = v + this.s4; this.s4 = y4 + v;
    this.lp = y4;
    this.bp = 4 * (y2 - 2 * y3 + y4) / this.c;  // s^2 / (1 + s)^4, unity at the cutoff
    this.hp = (u - 4 * y1 + 6 * y2 - 4 * y3 + y4) / this.c;  // s^4 / (1 + s)^4, unity passband
  }
}

class VcfDsp {
  /** Command. Allocates both filter cores and the response display buffer. */
  constructor(sampleRate) {
    this.sr = sampleRate; this.svf = new LimitedSvf(sampleRate); this.ladder = new Ladder();
    this.hz = 1000; this.curve = new Float32Array(CURVE_POINTS);
    this.dcK = 1 - Math.exp(-2 * Math.PI * DC_BLOCK_HZ / sampleRate); this.dcLp = 0; this.dcBp = 0; this.dcHp = 0;
  }
  /** Near-pure function (updates the filter state). Cutoff in Hz from the knob, the CV (scaled by amount) and V/OCT. */
  cutoffHz(p, cv, voct) {
    return clamp(p.cutoff * Math.pow(2, cv * p.fm * CV_OCTAVES + voct), CUTOFF_MIN_HZ, this.sr * CUTOFF_MAX_RATIO);
  }
  /** Command. Tunes the active core to this.hz and a RES setting. */
  setCore(core, ladder, res) { core.set(Math.tan(Math.PI * this.hz / this.sr), ladder ? ladderK(res) : svfK(res)); }
  /** Command. Filters IN into LP, BP and HP; cutoff follows CV and V/OCT per sample when they are patched. */
  process(n, inp, out, p, ctx) {
    const ladder = p.slope === 1, core = ladder ? this.ladder : this.svf, c = ctx.connected;
    const perSample = c.cv || c.voct || c.res;
    const level = ladder ? LADDER_IN : SVF_IN, pre = dbToGain(DRIVE_MAX_DB * p.drive) * level;
    const post = 1 / (level * (1 + DRIVE_MAKEUP * p.drive) * (ladder ? 1 : 1 + SVF_RES_TRIM * p.res)), dcK = this.dcK;
    if (!perSample) { this.hz = this.cutoffHz(p, 0, 0); this.setCore(core, ladder, p.res); }
    const {in: x, cv, voct, res} = inp, {lp, bp, hp} = out;
    for (let i = 0; i < n; i++) {
      if (perSample) { this.hz = this.cutoffHz(p, cv[i], voct[i]); this.setCore(core, ladder, p.res + res[i]); }
      core.process(ladder ? x[i] * pre : Math.tanh(x[i] * pre + ANTI_DENORMAL));
      const l = core.lp * post, b = core.bp * post, h = core.hp * post;
      this.dcLp += (l - this.dcLp) * dcK; this.dcBp += (b - this.dcBp) * dcK; this.dcHp += (h - this.dcHp) * dcK;
      lp[i] = l - this.dcLp; bp[i] = b - this.dcBp; hp[i] = h - this.dcHp;
    }
    this.res = perSample ? clamp(p.res + res[n - 1], 0, 1) : p.res; this.ladderMode = ladder;
  }
  /** Query. Low-pass response curve at the current (modulated) cutoff, with the cutoff marked. */
  ui(p) {
    const span = Math.log(CURVE_HI_HZ / CURVE_LO_HZ);
    for (let i = 0; i < CURVE_POINTS; i++) {
      const hz = CURVE_LO_HZ * Math.exp(span * i / (CURVE_POINTS - 1));
      const db = lowpassDb(hz / this.hz, this.ladderMode ?? p.slope === 1, this.res ?? p.res);
      this.curve[i] = clamp((db - CURVE_DB_LO) / (CURVE_DB_HI - CURVE_DB_LO), 0, 1);
    }
    return {curve: {points: this.curve, cursor: clamp(Math.log(this.hz / CURVE_LO_HZ) / span, 0, 1)}};
  }
}

/**
 * Pure function. VCA gain for a control value (CV × LEVEL, 0..1 nominal); negative controls close the VCA.
 *
 * @example vcaGain(0.5, false) // 0.5
 * @example vcaGain(0.5, true) // 0.0308 (about -30 dB, half way down a 60 dB exponential law)
 * @example vcaGain(1, true) // 1
 */
export function vcaGain(control, exp) {
  const x = Math.max(control, 0);
  return exp ? (Math.exp(VCA_EXP_CURVE * x) - 1) / (Math.exp(VCA_EXP_CURVE) - 1) : x;
}

class VcaDsp {
  /** Command. Allocates gain smoothers and meters. */
  constructor(sampleRate) {
    this.k = 1 - Math.exp(-1 / (VCA_SMOOTH_SECONDS * sampleRate));
    this.g1 = 0; this.g2 = 0; this.peak = [0, 0];
    this.fall = Math.exp(-128 / (METER_FALL_SECONDS * sampleRate));
  }
  /** Command. Two VCAs; unpatched CV1 = 1, CV2 follows CV1, IN2 follows IN1. */
  process(n, inp, out, p, ctx) {
    const c = ctx.connected, exp = p.resp === 1;
    const in2 = c.in2 ? inp.in2 : inp.in1;
    const cv1 = c.cv1 ? inp.cv1 : null, cv2 = c.cv2 ? inp.cv2 : cv1;
    const k = this.k;
    let g1 = this.g1, g2 = this.g2, pk1 = 0, pk2 = 0;
    for (let i = 0; i < n; i++) {
      g1 += (vcaGain((cv1 ? cv1[i] : 1) * p.level1, exp) - g1) * k;
      g2 += (vcaGain((cv2 ? cv2[i] : 1) * p.level2, exp) - g2) * k;
      const a = inp.in1[i] * g1, b = in2[i] * g2;
      out.out1[i] = a; out.out2[i] = b;
      pk1 = Math.max(pk1, Math.abs(a)); pk2 = Math.max(pk2, Math.abs(b));
    }
    this.g1 = g1 + ANTI_DENORMAL; this.g2 = g2 + ANTI_DENORMAL;
    this.peak[0] = Math.max(pk1, this.peak[0] * this.fall); this.peak[1] = Math.max(pk2, this.peak[1] * this.fall);
  }
  /** Query. Output level meters. */
  ui() { return {meter: [Math.min(1, this.peak[0]), Math.min(1, this.peak[1])]}; }
}

const formatDriveDb = v => `+${(DRIVE_MAX_DB * v).toFixed(1)} dB`;
const formatCvDepth = v => `${v >= 0 ? "+" : ""}${(v * CV_OCTAVES).toFixed(1)} oct/V`;

export const FILTERS = [
  {
    type: "vcf", name: "VCF", title: "Multimode filter", info: "Ladder or SVF filter: low, band and high pass at once, self-oscillates", category: "Filters & amps", w: 4,
    params: [
      {id: "cutoff", label: "CUTOFF", kind: "knob", size: 2, at: [0, 0], min: 20, max: 20000, def: 1200, curve: "exp", format: formatHz},
      {id: "res", label: "RES", kind: "knob", size: 2, at: [2, 0], min: 0, max: 1, def: 0.3, format: formatPct},
      {id: "drive", label: "DRIVE", kind: "knob", at: [0, 2], min: 0, max: 1, def: 0.15, format: formatDriveDb},
      {id: "fm", label: "CV AMT", kind: "knob", at: [1, 2], min: -1, max: 1, def: 0.5, bipolar: true, format: formatCvDepth},
      {id: "slope", label: "SLOPE", kind: "choice", at: [2, 2], w: 2, options: ["12 dB", "24 dB"], def: 1},
    ],
    inputs: [
      {id: "in", label: "IN", at: [0, 5]}, {id: "cv", label: "CV", at: [1, 5]},
      {id: "voct", label: "V/OCT", at: [2, 5]}, {id: "res", label: "RES", at: [3, 5]},
    ],
    outputs: [{id: "lp", label: "LP", at: [0, 6]}, {id: "bp", label: "BP", at: [1, 6]}, {id: "hp", label: "HP", at: [2, 6]}],
    displays: [{kind: "curve", at: [0, 3], w: 4, h: 2}],
    dsp: VcfDsp,
  },
  {
    type: "vca", name: "VCA", title: "Dual VCA", info: "Two amplifiers; CV 2 and IN 2 follow channel 1 when unpatched", category: "Filters & amps", w: 2,
    params: [
      {id: "level1", label: "LEVEL1", kind: "knob", at: [0, 0], min: 0, max: 1, def: 1, format: formatPct},
      {id: "level2", label: "LEVEL2", kind: "knob", at: [1, 0], min: 0, max: 1, def: 1, format: formatPct},
      {id: "resp", label: "RESP", kind: "choice", at: [0, 1], w: 2, options: ["LIN", "EXP"], def: 0},
    ],
    inputs: [
      {id: "cv1", label: "CV1", at: [0, 4]}, {id: "cv2", label: "CV2", at: [1, 4]},
      {id: "in1", label: "IN1", at: [0, 5]}, {id: "in2", label: "IN2", at: [1, 5]},
    ],
    outputs: [{id: "out1", label: "OUT1", at: [0, 6]}, {id: "out2", label: "OUT2", at: [1, 6]}],
    displays: [{kind: "meter", at: [0, 2], w: 2, h: 2}],
    dsp: VcaDsp,
  },
];

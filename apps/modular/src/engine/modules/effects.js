/** Module definitions: effects (see ../registry.js for the format). */
import {clamp, softClip, dbToGain, DelayLine, Trigger, TWO_PI} from "../dsp.js";

const ANTI_DENORMAL = 1e-20;  // values smaller than this in a feedback path are flushed to 0 so float32 buffers never hold denormals

// ---- DELAY ----
const DELAY_MAX_SECONDS = 4;  // buffer length: room for the 2 s knob plus clock-synced times of slow clocks (memory is the limit)
const DELAY_GLIDE_SECONDS = 0.12;  // time changes glide like a tape machine's motor instead of jumping (no clicks)
const DELAY_MAX_SLEW = 0.8;  // fastest change of delay per sample: playback speed stays within 0.2x..1.8x, never reverses
const FB_SAT = 1.2;  // feedback saturation knee: normal repeats pass nearly clean, self-oscillation settles near this level
const DARK_LO_HZ = 600, DARK_HI_HZ = 20000;  // TONE below centre: loop low-pass from 600 Hz (murky tape) to open
const THIN_LO_HZ = 20, THIN_HI_HZ = 1500;  // TONE above centre: loop high-pass from 20 Hz (DC guard) to 1.5 kHz (telephone)
const WOW_MAX_MS = 4;  // tape wow depth at full WOW: a clear warble, not a vibrato effect
const WOW_HZ_A = 0.53, WOW_HZ_B = 0.21;  // two unrelated slow rates so the wow never sounds like a regular LFO
const TIME_CV_OCTAVES = 2;  // TIME CV depth at full amount: 1 V doubles the time twice
const TAP_LIGHT_SECONDS = 0.03;  // how long the tap light flashes on each repeat
const DELAY_DIVS = [0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1, 1.5, 2];  // delay as a fraction of the clock period
const DELAY_DIV_NAMES = ["1/4", "1/3", "1/2", "2/3", "3/4", "1", "3/2", "2"];

// ---- REVERB (Dattorro plate, J. Dattorro, "Effect Design Part 1", JAES 1997) ----
const PLATE_SR = 29761;  // the sample rate Dattorro's delay lengths are given at
const PLATE_IN_AP = [142, 107, 379, 277];  // input diffusers (samples at PLATE_SR)
const PLATE_IN_COEF = [0.75, 0.75, 0.625, 0.625];  // input diffusion 1 and 2
const PLATE_L = [672, 4453, 1800, 3720], PLATE_R = [908, 4217, 2656, 3163];  // tank halves: mod allpass, delay, allpass, delay
const PLATE_DECAY_DIFF1 = -0.7;  // modulated tank allpass coefficient (decay diffusion 1)
const PLATE_EXCURSION = 16;  // modulated allpass depth (PLATE_SR samples) at MOD = 0.5
const PLATE_OUT_GAIN = 0.6;  // Dattorro's output tap scale
const PLATE_LFO_HZ_L = 0.71, PLATE_LFO_HZ_R = 0.53;  // tank modulation rates: slow, unrelated, so tails shimmer without pitch wobble
const SIZE_MAX = 2;  // largest SIZE knob value (sets buffer memory)
const PREDELAY_MAX_SECONDS = 1;  // pre-delay buffer length (memory)
const DAMP_LO_HZ = 600, DAMP_HI_HZ = 16000;  // DAMP knob sweep of the tank low-pass: full DAMP = dark hall, 0 = bright metal plate
const INPUT_BANDWIDTH_HZ = 9000;  // input low-pass (Dattorro's bandwidth filter): tames hiss and harsh transients into the tank
const TANK_HP_HZ = 25;  // tank high-pass: stops DC and sub rumble from building up at long decays
const TANK_LIMIT = 3;  // soft ceiling in the tank: inaudible normally, keeps a frozen tank fed by loud input bounded
const FREEZE_SECONDS = 0.05;  // freeze fades in and out this fast: no click, still feels instant
const SIZE_GLIDE_SECONDS = 0.3;  // SIZE moves glide: the tank stretches with a gentle pitch bend, never a click
const DECAY_CV_OCTAVES = 2;  // DECAY CV depth: ±1 V halves or doubles the decay time twice

// ---- CHORUS ----
const CHORUS_MAX_SECONDS = 0.05;  // delay buffer: longest base delay plus depth
const CHORUS_MODES = [  // base delay and modulation depth at full DEPTH (ms), taps per side, wet low-pass (Hz)
  {name: "CHORUS", baseMs: 11, depthMs: 4, taps: 2, wetHz: 10000},
  {name: "ENSEMBLE", baseMs: 7, depthMs: 2.5, taps: 3, wetHz: 9000},
  {name: "FLANGE", baseMs: 0.3, depthMs: 6, taps: 1, wetHz: 18000},
];
const ENSEMBLE_FAST_RATIO = 9;  // ensemble vibrato rate relative to RATE: the Solina string-machine slow + fast LFO pair
const ENSEMBLE_FAST_MS = 0.35;  // ensemble vibrato depth at full DEPTH
const CHORUS_FB_MAX = 0.95;  // feedback limit: |fb| must stay below 1 for the comb loop to decay
const LFO_POINTS = 64;  // LFO display resolution

// ---- DRIVE ----
const OS = 4;  // oversampling factor for the waveshaper
const OS_TAPS = 97;  // anti-alias FIR length: odd so the up+down latency, (OS_TAPS - 1) / OS = 24 samples, is whole
const OS_PHASE_TAPS = Math.ceil(OS_TAPS / OS);  // taps per polyphase branch
const OS_CUTOFF = 0.115;  // FIR cutoff as a fraction of the oversampled rate (22 kHz at 48 kHz): stopband starts before aliases fold into the audible band
const OS_LATENCY = (OS_TAPS - 1) / OS;  // samples the wet path lags; the dry path is delayed to match
const DRIVE_MAX_DB = 36;  // gain into the shaper at full DRIVE
const SOFT_BIAS = 0.2;  // SOFT asymmetry: adds even harmonics like a tube stage (the offset is removed after)
const SOFT_OFFSET = Math.tanh(SOFT_BIAS);  // subtracted so SOFT passes silence as silence
const CRUSH_BITS_MAX = 12, CRUSH_BITS_MIN = 2;  // CRUSH depth sweep: from barely there to a 4-level square
const CRUSH_RATE_OCTAVES = 5;  // CRUSH sample-rate reduction at full DRIVE: down to 1/32 of the sample rate
const DC_BLOCK_HZ = 10;  // removes the offset of asymmetric shaping
const TILT_HZ = 700, TILT_DB = 9;  // TONE tilt pivot and the boost/cut at either end
const CURVE_POINTS = 64;  // transfer-curve display resolution

/**
 * Pure function. Percent readout for a 0..1 (or ±1) knob.
 *
 * @example formatPct(0.35) // "35 %"
 */
function formatPct(v) { return `${Math.round(v * 100)} %`; }

/**
 * Pure function. Time readout from seconds.
 *
 * @example formatSeconds(0.0042) // "4.2 ms"
 * @example formatSeconds(0.375) // "375 ms"
 * @example formatSeconds(4.2) // "4.20 s"
 */
function formatSeconds(s) {
  if (s >= 1) return `${s.toFixed(2)} s`;
  return `${(s * 1000).toFixed(s < 0.01 ? 1 : 0)} ms`;
}

/**
 * Pure function. Exponential interpolation from lo to hi for t in 0..1 (for frequency and time sweeps).
 *
 * @example expLerp(20, 20000, 0.5) // 632.5
 */
function expLerp(lo, hi, t) { return lo * Math.pow(hi / lo, t); }

/**
 * Pure function. One-pole filter coefficient for a cutoff (use as y += (x - y) * k).
 *
 * @example onePoleK(1000, 48000) // 0.1226
 */
function onePoleK(hz, sampleRate) { return 1 - Math.exp(-TWO_PI * hz / sampleRate); }

/**
 * Pure function. Zero for values too small to matter, so feedback buffers never hold denormals.
 *
 * @example flush(1e-30) // 0
 * @example flush(0.5) // 0.5
 */
function flush(x) { return x > -ANTI_DENORMAL && x < ANTI_DENORMAL ? 0 : x; }

/**
 * Pure function. Equal-power dry/wet gains for a MIX setting.
 *
 * @example mixGains(0) // [1, 0]
 * @example mixGains(0.5) // [0.7071, 0.7071]
 */
function mixGains(mix) { const a = clamp(mix, 0, 1) * Math.PI / 2; return [Math.cos(a), Math.sin(a)]; }

/**
 * Pure function. Delay feedback saturator: about unity for normal repeats, levels off at FB_SAT.
 *
 * @example tapeSat(0.3) // 0.2984
 * @example tapeSat(10) // 1.2
 */
function tapeSat(x) { return FB_SAT * softClip(x / FB_SAT); }

/**
 * Pure function. Delay loop filter cutoffs for TONE (0..1): [low-pass Hz, high-pass Hz]; centre is open.
 *
 * @example toneCutoffs(0.5) // [20000, 20]
 * @example toneCutoffs(0) // [600, 20]
 * @example toneCutoffs(1) // [20000, 1500]
 */
function toneCutoffs(tone) {
  const t = clamp(tone, 0, 1);
  return t < 0.5 ? [expLerp(DARK_LO_HZ, DARK_HI_HZ, 2 * t), THIN_LO_HZ] : [DARK_HI_HZ, expLerp(THIN_LO_HZ, THIN_HI_HZ, 2 * t - 1)];
}

/**
 * Pure function. TONE knob readout.
 *
 * @example formatTone(0.25) // "LP 3.5k"
 * @example formatTone(0.5) // "OPEN"
 */
function formatTone(tone) {
  if (Math.abs(tone - 0.5) < 0.01) return "OPEN";
  const [lp, hp] = toneCutoffs(tone), hz = tone < 0.5 ? lp : hp;
  return `${tone < 0.5 ? "LP" : "HP"} ${hz >= 1000 ? (hz / 1000).toFixed(1) + "k" : Math.round(hz)}`;
}

class DelayDsp {
  /** Command. Allocates the two delay lines and the clock tracker. */
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.maxD = Math.floor(DELAY_MAX_SECONDS * sampleRate);
    this.lineL = new DelayLine(this.maxD + 8); this.lineR = new DelayLine(this.maxD + 8);
    this.d = 0.3 * sampleRate; this.glideK = 1 - Math.exp(-1 / (DELAY_GLIDE_SECONDS * sampleRate));
    this.clock = new Trigger(); this.since = 0; this.period = 0; this.edges = 0;
    this.lpL = 0; this.lpR = 0; this.hpL = 0; this.hpR = 0;
    this.wowA = 0; this.wowB = 0; this.wowL = 0; this.wowR = 0; this.tap = 0; this.lightLeft = 0; this.synced = false;
  }
  /** Near-pure function (advances the wow phases). Wow offset in samples at the end of this block, for L and R. */
  wowAt(n, depth) {
    this.wowA = (this.wowA + WOW_HZ_A * n / this.sr) % 1; this.wowB = (this.wowB + WOW_HZ_B * n / this.sr) % 1;
    const a = TWO_PI * this.wowA, b = TWO_PI * this.wowB;
    this.wowL = depth * (1 + 0.7 * Math.sin(a) + 0.3 * Math.sin(b));
    this.wowR = depth * (1 + 0.7 * Math.cos(a) + 0.3 * Math.cos(b));
  }
  /** Command. Stereo delay with saturating feedback, loop tone filter, ping-pong and clock sync. */
  process(n, inp, out, p, ctx) {
    const c = ctx.connected, inL = inp.l, inR = c.r ? inp.r : inp.l, clk = inp.clock, tcv = inp.time;
    if (!c.clock) { this.edges = 0; this.period = 0; }
    const [lpHz, hpHz] = toneCutoffs(p.tone), lpK = onePoleK(lpHz, this.sr), hpK = onePoleK(hpHz, this.sr);
    const [dry, wet] = mixGains(p.mix), fb = p.fdbk, ping = p.ping === 1, ratio = DELAY_DIVS[p.div];
    const wowL0 = this.wowL, wowR0 = this.wowR;
    this.wowAt(n, p.wow * WOW_MAX_MS * 0.001 * this.sr / 2);
    const dWowL = (this.wowL - wowL0) / n, dWowR = (this.wowR - wowR0) / n;
    const cvAmt = p.tcv * TIME_CV_OCTAVES;
    for (let i = 0; i < n; i++) {
      if (c.clock) {
        this.since++;
        if (this.clock.process(clk[i])) { if (this.edges > 0) this.period = this.since; this.since = 0; this.edges++; }
      }
      this.synced = this.period > 0;
      let target = this.synced ? this.period * ratio : p.time * this.sr;
      if (c.time) target *= Math.pow(2, tcv[i] * cvAmt);
      target = clamp(target, 1, this.maxD);
      this.d += clamp((target - this.d) * this.glideK, -DELAY_MAX_SLEW, DELAY_MAX_SLEW);
      const wl = this.lineL.read(this.d + wowL0 + dWowL * i), wr = this.lineR.read(this.d + wowR0 + dWowR * i);
      this.lpL += (wl - this.lpL) * lpK; this.lpR += (wr - this.lpR) * lpK;
      this.hpL += (this.lpL - this.hpL) * hpK; this.hpR += (this.lpR - this.hpR) * hpK;
      const fl = tapeSat((this.lpL - this.hpL) * fb), fr = tapeSat((this.lpR - this.hpR) * fb);
      if (ping) { this.lineL.write(flush(0.5 * (inL[i] + inR[i]) + fr)); this.lineR.write(flush(fl)); }
      else { this.lineL.write(flush(inL[i] + fl)); this.lineR.write(flush(inR[i] + fr)); }
      out.l[i] = dry * inL[i] + wet * wl; out.r[i] = dry * inR[i] + wet * wr;
    }
    this.lpL = flush(this.lpL); this.lpR = flush(this.lpR); this.hpL = flush(this.hpL); this.hpR = flush(this.hpR);
    this.tap += n / this.d;
    if (this.tap >= 1) { this.tap -= Math.floor(this.tap); this.lightLeft = TAP_LIGHT_SECONDS * this.sr; }
    this.lightLeft -= n;
  }
  /** Query. Current delay time, sync state and the tap light. */
  ui(p) {
    return {text: [formatSeconds(this.d / this.sr), this.synced ? `SYNC ${DELAY_DIV_NAMES[p.div]}` : "FREE"], lights: [this.lightLeft > 0 ? 1 : 0]};
  }
}

/**
 * Near-pure function (mutates its buffer). Delay buffer with linear-interpolated taps and a Schroeder allpass step, the
 * building block of the plate. tap(d) reads the value written d samples ago (1 = the last one).
 *
 * @example const r = new Ring(16); r.write(1); r.write(2); r.tap(1.5) // 1.5
 */
class Ring {
  constructor(length) {
    let size = 1;
    while (size < length + 2) size <<= 1;  // power of two, so the index wraps with a mask
    this.buf = new Float32Array(size); this.mask = size - 1; this.pos = 0;
  }
  /** Command. Append one sample. */
  write(x) { this.pos = (this.pos + 1) & this.mask; this.buf[this.pos] = x; }
  /** Query. Value written d samples ago, linearly interpolated (d ≥ 1). */
  tap(d) {
    const i = Math.floor(d), f = d - i, b = this.buf, m = this.mask, p = this.pos;
    const a = b[(p - i + 1) & m], c = b[(p - i) & m];
    return a + (c - a) * f;
  }
  /** Command. Allpass with delay d and coefficient g: returns g·v + delayed, stores v = x − g·delayed. */
  allpass(x, d, g) {
    const z = this.tap(d), v = flush(x - g * z);
    this.write(v);
    return z + g * v;
  }
}

/**
 * Pure function. Reverb tank gain per decay stage for an RT60 (two stages per tank half, each half `halfSeconds` long).
 *
 * @example plateGain(0.36, 4) // 0.8217 (60 dB down after 4 s)
 */
function plateGain(halfSeconds, rt60) { return Math.pow(10, -1.5 * halfSeconds / rt60); }

class ReverbDsp {
  /** Command. Allocates the plate's delay lines for the largest SIZE. */
  constructor(sampleRate) {
    this.sr = sampleRate;
    const maxScale = SIZE_MAX * sampleRate / PLATE_SR, excursion = 4 * PLATE_EXCURSION;
    this.pre = new DelayLine(Math.ceil(PREDELAY_MAX_SECONDS * sampleRate));
    this.inAp = PLATE_IN_AP.map(len => new Ring(Math.ceil(len * maxScale)));
    const tank = lens => lens.map((len, j) => new Ring(Math.ceil((len + (j === 0 ? excursion : 0)) * maxScale) + 4));
    this.tankL = tank(PLATE_L); this.tankR = tank(PLATE_R);
    this.scale = sampleRate / PLATE_SR; this.bw = 0; this.dampL = 0; this.dampR = 0; this.hpL = 0; this.hpR = 0;
    this.endL = 0; this.endR = 0; this.frozen = 0; this.sizeK = 1 - Math.exp(-128 / (SIZE_GLIDE_SECONDS * sampleRate));
    this.lfoL = 0; this.lfoR = 0; this.size = 1; this.rt = 4;
  }
  /** Command. Dattorro plate: diffused mono input into a modulated figure-eight tank, stereo taps out. */
  process(n, inp, out, p, ctx) {
    const c = ctx.connected, inL = inp.l, inR = c.r ? inp.r : inp.l, sr = this.sr;
    this.size += (p.size - this.size) * this.sizeK;  // slow size glide: a size move bends pitch gently, never clicks
    const s = this.size * sr / PLATE_SR, frzTarget = p.freeze === 1 || (c.freeze && inp.freeze[0] >= 0.5) ? 1 : 0;
    this.rt = p.decay * Math.pow(2, c.dcv ? inp.dcv[0] * DECAY_CV_OCTAVES : 0);
    const half = 0.5 * (PLATE_L[1] + PLATE_L[2] + PLATE_L[3] + PLATE_L[0] + PLATE_R[0] + PLATE_R[1] + PLATE_R[2] + PLATE_R[3]) * this.size / PLATE_SR;
    const [dry, wet] = mixGains(p.mix), bwK = onePoleK(INPUT_BANDWIDTH_HZ, sr), hpK = onePoleK(TANK_HP_HZ, sr);
    const dampK0 = onePoleK(expLerp(DAMP_HI_HZ, DAMP_LO_HZ, p.damp), sr), g0 = plateGain(half, this.rt);
    const preD = Math.max(1, p.pre * sr), exc = p.mod * 2 * PLATE_EXCURSION * s;
    const lfoIncL = TWO_PI * PLATE_LFO_HZ_L / sr, lfoIncR = TWO_PI * PLATE_LFO_HZ_R / sr, frzK = 1 - Math.exp(-1 / (FREEZE_SECONDS * sr));
    const [aL, dL1, apL, dL2] = this.tankL, [aR, dR1, apR, dR2] = this.tankR;
    for (let i = 0; i < n; i++) {
      this.frozen += (frzTarget - this.frozen) * frzK;
      const f = this.frozen, g = g0 + (1 - g0) * f, dampK = dampK0 + (1 - dampK0) * f;
      const diff2 = clamp(g + 0.15, 0.25, 0.5);  // decay diffusion 2 follows the decay, per Dattorro
      this.pre.write(0.5 * (inL[i] + inR[i]) * (1 - f));
      this.bw += (this.pre.read(preD) - this.bw) * bwK;
      let x = this.bw;
      for (let j = 0; j < 4; j++) x = this.inAp[j].allpass(x, PLATE_IN_AP[j] * s, PLATE_IN_COEF[j]);
      this.lfoL += lfoIncL; this.lfoR += lfoIncR;
      if (this.lfoL > TWO_PI) this.lfoL -= TWO_PI;
      if (this.lfoR > TWO_PI) this.lfoR -= TWO_PI;
      // left half, fed by the end of the right half
      let v = TANK_LIMIT * softClip((x + this.endR) / TANK_LIMIT);
      v = aL.allpass(v, PLATE_L[0] * s + exc * (1 + Math.sin(this.lfoL)), PLATE_DECAY_DIFF1);
      dL1.write(v);
      this.dampL += (dL1.tap(PLATE_L[1] * s) - this.dampL) * dampK;
      this.hpL += (this.dampL - this.hpL) * hpK;
      v = apL.allpass((this.dampL - this.hpL) * g, PLATE_L[2] * s, diff2);
      dL2.write(v);
      const endL = dL2.tap(PLATE_L[3] * s) * g;
      // right half, fed by the end of the left half
      v = TANK_LIMIT * softClip((x + this.endL) / TANK_LIMIT);
      v = aR.allpass(v, PLATE_R[0] * s + exc * (1 + Math.sin(this.lfoR)), PLATE_DECAY_DIFF1);
      dR1.write(v);
      this.dampR += (dR1.tap(PLATE_R[1] * s) - this.dampR) * dampK;
      this.hpR += (this.dampR - this.hpR) * hpK;
      v = apR.allpass((this.dampR - this.hpR) * g, PLATE_R[2] * s, diff2);
      dR2.write(v);
      this.endR = dR2.tap(PLATE_R[3] * s) * g;
      this.endL = endL;
      // output taps (Dattorro table 2), positions scaled like the tank
      const yl = dR1.tap(266 * s) + dR1.tap(2974 * s) - apR.tap(1913 * s) + dR2.tap(1996 * s) - dL1.tap(1990 * s) - apL.tap(187 * s) - dL2.tap(1066 * s);
      const yr = dL1.tap(353 * s) + dL1.tap(3627 * s) - apL.tap(1228 * s) + dL2.tap(2673 * s) - dR1.tap(2111 * s) - apR.tap(335 * s) - dR2.tap(121 * s);
      out.l[i] = dry * inL[i] + wet * PLATE_OUT_GAIN * yl;
      out.r[i] = dry * inR[i] + wet * PLATE_OUT_GAIN * yr;
    }
    this.bw = flush(this.bw); this.dampL = flush(this.dampL); this.dampR = flush(this.dampR); this.hpL = flush(this.hpL); this.hpR = flush(this.hpR);
  }
  /** Query. Decay time and size readout. */
  ui() {
    return {text: [this.frozen > 0.5 ? "FROZEN" : `RT60 ${formatSeconds(this.rt)}`, `SIZE ${this.size.toFixed(2)}x`]};
  }
}

/**
 * Pure function. Rounded triangle LFO for a [0, 1) phase: triangle with softened peaks, so pitch sweeps turn smoothly.
 *
 * @example roundTri(0) // 0
 * @example roundTri(0.25) // 1
 * @example roundTri(0.125) // 0.6875
 */
function roundTri(phase) {
  const t = 1 - 4 * Math.abs(((phase + 0.25) % 1) - 0.5);
  return t * (1.5 - 0.5 * t * t);
}

class ChorusDsp {
  /** Command. Allocates the delay lines and the LFO display. */
  constructor(sampleRate) {
    this.sr = sampleRate;
    const len = Math.ceil(CHORUS_MAX_SECONDS * sampleRate);
    this.lineL = new DelayLine(len); this.lineR = new DelayLine(len);
    this.phase = 0; this.fast = 0; this.fbL = 0; this.fbR = 0; this.lpL = 0; this.lpR = 0;
    this.curve = new Float32Array(LFO_POINTS);
    for (let i = 0; i < LFO_POINTS; i++) this.curve[i] = 0.5 + 0.5 * roundTri(i / LFO_POINTS);
  }
  /** Command. Stereo chorus: modulated taps per side, right side LFOs in quadrature with the left. */
  process(n, inp, out, p, ctx) {
    const c = ctx.connected, inL = inp.l, inR = c.r ? inp.r : inp.l, sr = this.sr;
    const mode = CHORUS_MODES[p.mode], taps = mode.taps, flange = p.mode === 2;
    const rate = p.rate * (c.rate ? Math.pow(2, inp.rate[0]) : 1);  // RATE CV at 1 V/oct
    const inc = rate / sr, fastInc = inc * ENSEMBLE_FAST_RATIO;
    const base = mode.baseMs * 0.001 * sr, depth = p.depth * mode.depthMs * 0.001 * sr;
    const fastDepth = p.mode === 1 ? p.depth * ENSEMBLE_FAST_MS * 0.001 * sr : 0;
    const fb = clamp(p.fdbk, -CHORUS_FB_MAX, CHORUS_FB_MAX), wetK = onePoleK(mode.wetHz, sr), norm = 1 / taps, mix = p.mix;
    for (let i = 0; i < n; i++) {
      this.phase += inc; if (this.phase >= 1) this.phase -= 1;
      this.fast += fastInc; if (this.fast >= 1) this.fast -= 1;
      this.lineL.write(flush(inL[i] + fb * this.fbL)); this.lineR.write(flush(inR[i] + fb * this.fbR));
      let sl = 0, sR = 0;
      for (let j = 0; j < taps; j++) {
        const ph = this.phase + j / taps, fph = this.fast + j / taps;
        const lfoL = roundTri(ph % 1), lfoR = roundTri((ph + 0.25) % 1);
        const vibL = fastDepth ? Math.sin(TWO_PI * fph) * fastDepth : 0, vibR = fastDepth ? Math.cos(TWO_PI * fph) * fastDepth : 0;
        const dl = flange ? base + depth * 0.5 * (1 + lfoL) : base + depth * lfoL + vibL;
        const dr = flange ? base + depth * 0.5 * (1 + lfoR) : base + depth * lfoR + vibR;
        sl += this.lineL.read(dl); sR += this.lineR.read(dr);
      }
      sl *= norm; sR *= norm;
      this.fbL = softClip(sl); this.fbR = softClip(sR);
      this.lpL += (sl - this.lpL) * wetK; this.lpR += (sR - this.lpR) * wetK;
      out.l[i] = (1 - mix) * inL[i] + mix * this.lpL; out.r[i] = (1 - mix) * inR[i] + mix * this.lpR;
    }
    this.lpL = flush(this.lpL); this.lpR = flush(this.lpR);
  }
  /** Query. LFO shape with the current phase marked. */
  ui() { return {curve: {points: this.curve, cursor: this.phase}}; }
}

/**
 * Pure function. Windowed-sinc (Blackman) low-pass FIR, normalised to unity DC gain.
 *
 * Args:
 *     taps (number): Length (odd for a whole-sample delay)
 *     cutoff (number): Cutoff as a fraction of the sample rate (0..0.5)
 *
 * @example lowpassFir(5, 0.25) // Float64Array [0, 0.2048, 0.5903, 0.2048, 0] (sums to 1)
 */
export function lowpassFir(taps, cutoff) {
  const h = new Float64Array(taps), mid = (taps - 1) / 2;
  let sum = 0;
  for (let i = 0; i < taps; i++) {
    const t = i - mid, sinc = t === 0 ? 2 * cutoff : Math.sin(TWO_PI * cutoff * t) / (Math.PI * t);
    const w = 0.42 - 0.5 * Math.cos(TWO_PI * i / (taps - 1)) + 0.08 * Math.cos(2 * TWO_PI * i / (taps - 1));
    h[i] = sinc * w; sum += h[i];
  }
  for (let i = 0; i < taps; i++) h[i] /= sum;
  return h;
}

/**
 * Pure function. The drive waveshaper for one sample (gain already applied); modes 0 SOFT, 1 HARD, 2 FOLD
 * (CRUSH is stateful and lives in DriveDsp).
 *
 * @example shape(0, 0.5) // 0.4070 (tanh(0.7) - tanh(0.2): slightly asymmetric)
 * @example shape(1, 3) // 1 (hard clip)
 * @example shape(2, 2) // 0 (folded back through zero)
 */
export function shape(mode, x) {
  if (mode === 0) return Math.tanh(x + SOFT_BIAS) - SOFT_OFFSET;
  if (mode === 1) return clamp(x, -1, 1);
  return Math.sin(x * Math.PI / 2);
}

class DriveDsp {
  /** Command. Designs the oversampling FIR and allocates its histories. */
  constructor(sampleRate) {
    this.sr = sampleRate;
    const h = lowpassFir(OS_TAPS, OS_CUTOFF);
    this.h = h;
    this.poly = new Float64Array(OS * OS_PHASE_TAPS);  // poly[ph * P + k] = h[ph + OS k]
    for (let ph = 0; ph < OS; ph++) for (let k = 0; k < OS_PHASE_TAPS; k++) this.poly[ph * OS_PHASE_TAPS + k] = h[ph + OS * k] ?? 0;
    this.xh = new Float64Array(2 * OS_PHASE_TAPS); this.xi = 0;  // input history, written twice so reads never wrap
    this.sh = new Float64Array(2 * OS_TAPS); this.si = 0;  // shaped (oversampled) history, same trick
    this.dry = new Float32Array(64); this.di = 0;  // dry delay line to match OS_LATENCY
    this.hold = 0; this.held = 0; this.dc = 0; this.dcOut = 0; this.tilt = 0;
    this.curve = new Float32Array(CURVE_POINTS);
  }
  /** Near-pure function (advances the CRUSH hold). One oversampled CRUSH sample: bit and sample-rate reduction. */
  crush(x, amount) {
    const a = clamp(amount, 0, 1);
    this.hold += 1 / (OS * Math.pow(2, a * CRUSH_RATE_OCTAVES));
    if (this.hold >= 1) {
      this.hold -= 1;
      const levels = Math.pow(2, CRUSH_BITS_MAX - a * (CRUSH_BITS_MAX - CRUSH_BITS_MIN) - 1);
      this.held = Math.round(clamp(x, -1, 1) * levels) / levels;
    }
    return this.held;
  }
  /** Command. 4x-oversampled waveshaper with DC blocker, tilt tone, latency-matched dry/wet mix and output level. */
  process(n, inp, out, p, ctx) {
    const mode = p.mode, P = OS_PHASE_TAPS, N = OS_TAPS, poly = this.poly, h = this.h, xh = this.xh, sh = this.sh;
    const cvOn = ctx.connected.cv, x = inp.in, cv = inp.cv;
    let gain = dbToGain(DRIVE_MAX_DB * p.drive);
    const dcK = onePoleK(DC_BLOCK_HZ, this.sr), tiltK = onePoleK(TILT_HZ, this.sr);
    const hi = dbToGain(p.tone * TILT_DB), lo = dbToGain(-p.tone * TILT_DB), level = dbToGain(p.level), mix = p.mix;
    const dryMask = this.dry.length - 1;
    for (let i = 0; i < n; i++) {
      const amount = cvOn ? p.drive + cv[i] : p.drive;
      if (cvOn) gain = dbToGain(DRIVE_MAX_DB * amount);
      this.xi = (this.xi + 1) % P; xh[this.xi] = x[i]; xh[this.xi + P] = x[i];
      let y = 0;
      for (let ph = 0; ph < OS; ph++) {
        let up = 0;
        const o = ph * P, base = this.xi + P;
        for (let k = 0; k < P; k++) up += poly[o + k] * xh[base - k];
        up *= OS;
        const s = mode === 3 ? this.crush(up, amount) : shape(mode, up * gain);
        this.si = (this.si + 1) % N; sh[this.si] = s; sh[this.si + N] = s;
        if (ph === 0) {  // decimate on phase 0 so the total latency is a whole number of samples
          const b = this.si + N;
          for (let j = 0; j < N; j++) y += h[j] * sh[b - j];
        }
      }
      this.dc += (y - this.dc) * dcK;
      const w = y - this.dc;
      this.tilt += (w - this.tilt) * tiltK;
      const toned = lo * this.tilt + hi * (w - this.tilt);
      this.di = (this.di + 1) & dryMask; this.dry[this.di] = x[i];
      const d = this.dry[(this.di - OS_LATENCY) & dryMask];
      out.out[i] = level * ((1 - mix) * d + mix * toned);
    }
    this.dc = flush(this.dc); this.tilt = flush(this.tilt);
    this.amount = cvOn ? p.drive + cv[n - 1] : p.drive;
  }
  /** Query. Transfer curve of the current mode and drive (input -1..1 across, output -1..1 up). */
  ui(p) {
    const amount = this.amount ?? p.drive, gain = dbToGain(DRIVE_MAX_DB * amount);
    const levels = Math.pow(2, CRUSH_BITS_MAX - clamp(amount, 0, 1) * (CRUSH_BITS_MAX - CRUSH_BITS_MIN) - 1);
    for (let i = 0; i < CURVE_POINTS; i++) {
      const x = 2 * i / (CURVE_POINTS - 1) - 1;
      const y = p.mode === 3 ? Math.round(x * levels) / levels : shape(p.mode, x * gain);
      this.curve[i] = clamp(0.5 + 0.5 * y, 0, 1);
    }
    return {curve: {points: this.curve, cursor: -1}};
  }
}

const formatDb = v => `${v > 0 ? "+" : ""}${v.toFixed(1)} dB`;
const formatTilt = v => Math.abs(v) < 0.01 ? "FLAT" : `${v > 0 ? "BRIGHT" : "DARK"} ${Math.round(Math.abs(v) * TILT_DB)} dB`;

export const EFFECTS = [
  {
    type: "delay", name: "DELAY", title: "Stereo tape delay", info: "Repeats that dull as they fade, ping-pong, clock sync, self-oscillates past 100 %", category: "Effects", w: 4,
    params: [
      {id: "time", label: "TIME", kind: "knob", size: 2, at: [0, 0], min: 0.001, max: 2, def: 0.375, curve: "exp", format: formatSeconds},
      {id: "fdbk", label: "FDBK", kind: "knob", size: 2, at: [2, 0], min: 0, max: 1.1, def: 0.45, format: formatPct},
      {id: "tone", label: "TONE", kind: "knob", at: [0, 2], min: 0, max: 1, def: 0.4, format: formatTone},
      {id: "mix", label: "MIX", kind: "knob", at: [1, 2], min: 0, max: 1, def: 0.35, format: formatPct},
      {id: "tcv", label: "CV AMT", kind: "knob", at: [2, 2], min: -1, max: 1, def: 0, bipolar: true, format: formatPct},
      {id: "ping", label: "PING", kind: "toggle", at: [3, 2], def: 0},
      {id: "div", label: "DIV", kind: "choice", at: [2, 3], w: 2, options: DELAY_DIV_NAMES, def: 5},
      {id: "wow", label: "WOW", kind: "knob", at: [2, 4], min: 0, max: 1, def: 0.15, format: formatPct},
    ],
    inputs: [
      {id: "l", label: "L", at: [0, 5]}, {id: "r", label: "R", at: [1, 5]},
      {id: "clock", label: "CLOCK", at: [2, 5]}, {id: "time", label: "TIME", at: [3, 5]},
    ],
    outputs: [{id: "l", label: "L", at: [0, 6]}, {id: "r", label: "R", at: [1, 6]}],
    displays: [{kind: "text", at: [0, 3], w: 2, h: 2}],
    lights: [{at: [3, 4]}],
    dsp: DelayDsp,
  },
  {
    type: "reverb", name: "REVERB", title: "Plate reverb", info: "A plate with a moving tail, from small room to endless freeze", category: "Effects", w: 4,
    params: [
      {id: "size", label: "SIZE", kind: "knob", size: 2, at: [0, 0], min: 0.25, max: SIZE_MAX, def: 1, curve: "exp", format: v => `${v.toFixed(2)}x`},
      {id: "decay", label: "DECAY", kind: "knob", size: 2, at: [2, 0], min: 0.2, max: 100, def: 4, curve: "exp", format: formatSeconds},
      {id: "damp", label: "DAMP", kind: "knob", at: [0, 2], min: 0, max: 1, def: 0.45, format: v => `${(expLerp(DAMP_HI_HZ, DAMP_LO_HZ, v) / 1000).toFixed(1)} kHz`},
      {id: "pre", label: "PRE", kind: "knob", at: [1, 2], min: 0, max: PREDELAY_MAX_SECONDS, def: 0.02, format: formatSeconds},
      {id: "mod", label: "MOD", kind: "knob", at: [2, 2], min: 0, max: 1, def: 0.5, format: formatPct},
      {id: "mix", label: "MIX", kind: "knob", at: [3, 2], min: 0, max: 1, def: 0.35, format: formatPct},
      {id: "freeze", label: "FREEZE", kind: "toggle", at: [3, 3], def: 0},
    ],
    inputs: [
      {id: "l", label: "L", at: [0, 5]}, {id: "r", label: "R", at: [1, 5]},
      {id: "freeze", label: "FREEZE", at: [2, 5]}, {id: "dcv", label: "DECAY", at: [3, 5]},
    ],
    outputs: [{id: "l", label: "L", at: [0, 6]}, {id: "r", label: "R", at: [1, 6]}],
    displays: [{kind: "text", at: [0, 3], w: 3, h: 2}],
    dsp: ReverbDsp,
  },
  {
    type: "chorus", name: "CHORUS", title: "Stereo chorus", info: "Chorus, string-machine ensemble or flanger, wide stereo", category: "Effects", w: 3,
    params: [
      {id: "rate", label: "RATE", kind: "knob", size: 2, at: [0, 0], min: 0.03, max: 10, def: 0.6, curve: "exp", format: v => `${v.toFixed(v < 1 ? 2 : 1)} Hz`},
      {id: "depth", label: "DEPTH", kind: "knob", at: [2, 0], min: 0, max: 1, def: 0.5, format: formatPct},
      {id: "mix", label: "MIX", kind: "knob", at: [2, 1], min: 0, max: 1, def: 0.5, format: formatPct},
      {id: "mode", label: "MODE", kind: "choice", at: [0, 2], w: 2, options: CHORUS_MODES.map(m => m.name), def: 0},
      {id: "fdbk", label: "FDBK", kind: "knob", at: [2, 2], min: -CHORUS_FB_MAX, max: CHORUS_FB_MAX, def: 0, bipolar: true, format: formatPct},
    ],
    inputs: [{id: "l", label: "L", at: [0, 5]}, {id: "r", label: "R", at: [1, 5]}, {id: "rate", label: "RATE", at: [2, 5]}],
    outputs: [{id: "l", label: "L", at: [0, 6]}, {id: "r", label: "R", at: [1, 6]}],
    displays: [{kind: "curve", at: [0, 3], w: 3, h: 2}],
    dsp: ChorusDsp,
  },
  {
    type: "drive", name: "DRIVE", title: "Distortion", info: "Tube-ish soft clip, hard clip, wavefolder or bitcrusher, 4x oversampled", category: "Effects", w: 3,
    params: [
      {id: "drive", label: "DRIVE", kind: "knob", size: 2, at: [0, 0], min: 0, max: 1, def: 0.3, format: v => `+${(v * DRIVE_MAX_DB).toFixed(1)} dB`},
      {id: "tone", label: "TONE", kind: "knob", at: [2, 0], min: -1, max: 1, def: -0.2, bipolar: true, format: formatTilt},
      {id: "mix", label: "MIX", kind: "knob", at: [2, 1], min: 0, max: 1, def: 1, format: formatPct},
      {id: "mode", label: "MODE", kind: "choice", at: [0, 2], w: 2, options: ["SOFT", "HARD", "FOLD", "CRUSH"], def: 0},
      {id: "level", label: "LEVEL", kind: "knob", at: [2, 2], min: -24, max: 6, def: -4, format: formatDb},
    ],
    inputs: [{id: "in", label: "IN", at: [0, 5]}, {id: "cv", label: "DRIVE", at: [1, 5]}],
    outputs: [{id: "out", label: "OUT", at: [2, 6]}],
    displays: [{kind: "curve", at: [0, 3], w: 3, h: 2}],
    dsp: DriveDsp,
  },
];

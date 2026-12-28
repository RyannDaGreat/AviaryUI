/** Module definitions: modulation (see ../registry.js for the format). */
import {Trigger, PulseGen, OnePole, Rng, TWO_PI, TRIGGER_SECONDS, clamp} from "../dsp.js";
import {triangleWave} from "./sources.js";

const pct = v => `${Math.round(v * 100)} %`;

// ---------------------------------------------------------------- LFO

const LFO_SCOPE_POINTS = 128;  // display trace resolution: one point per pixel column at the default size
const LFO_SCOPE_CYCLES = 2;  // periods drawn on the display, the newest at the right edge
const LFO_CV_OCTAVES_LIMIT = 16;  // RATE CV is clamped to ±16 octaves: far beyond, 2^v overflows to Infinity and the phase turns NaN

/**
 * Pure function. Readout for an LFO rate: Hz when fast, seconds per cycle when slower than 1 Hz.
 *
 * @example formatRate(2) // "2.00 Hz"
 * @example formatRate(25) // "25.0 Hz"
 * @example formatRate(0.25) // "4.0 s"
 * @example formatRate(0.01) // "100 s"
 */
export function formatRate(hz) {
  if (hz >= 1) return `${hz.toFixed(hz < 10 ? 2 : 1)} Hz`;
  const s = 1 / hz;
  return `${s.toFixed(s < 10 ? 1 : 0)} s`;
}

/**
 * Pure function. The LFO's square for a [0, 1) phase and pulse width (naive: at LFO rates aliasing is inaudible).
 *
 * @example lfoSquare(0.2, 0.5) // 1
 * @example lfoSquare(0.7, 0.5) // -1
 */
export function lfoSquare(t, pw) { return t < pw ? 1 : -1; }

class LfoDsp {
  /** Command. Phase at 0, a first random S&H value. */
  constructor(sampleRate) {
    this.sr = sampleRate; this.phase = 0; this.rng = new Rng(); this.held = this.rng.bipolar(); this.sync = new Trigger();
    this.traces = [new Float32Array(LFO_SCOPE_POINTS), new Float32Array(LFO_SCOPE_POINTS)]; this.lights = [0];
  }
  /** Command. Advances the phase; fills SIN, TRI, SAW, SQR, S&H and the phase-shifted sine. */
  process(n, inp, out, p, ctx) {
    const {rate: rateIn, sync} = inp, {sin, tri, saw, sqr, sh, shift} = out;
    const cvOn = ctx.connected.rate, syncOn = ctx.connected.sync;
    const uni = p.mode === 1, scale = uni ? 0.5 : 1, offset = uni ? 0.5 : 0;  // UNI maps ±1 to 0..1
    const shiftPhase = p.phase / 360, baseInc = p.rate / this.sr;
    for (let i = 0; i < n; i++) {
      if (syncOn && this.sync.process(sync[i])) { this.phase = 0; this.held = this.rng.bipolar(); }
      const t = this.phase;
      sin[i] = Math.sin(TWO_PI * t) * scale + offset;
      tri[i] = triangleWave(t) * scale + offset;
      saw[i] = (2 * t - 1) * scale + offset;
      sqr[i] = lfoSquare(t, p.pw) * scale + offset;
      sh[i] = this.held * scale + offset;
      shift[i] = Math.sin(TWO_PI * (t + shiftPhase)) * scale + offset;
      const inc = cvOn ? baseInc * Math.pow(2, clamp(rateIn[i] * p.cv, -LFO_CV_OCTAVES_LIMIT, LFO_CV_OCTAVES_LIMIT)) : baseInc;
      this.phase += inc;
      if (this.phase >= 1) { this.phase -= Math.floor(this.phase); this.held = this.rng.bipolar(); }  // a new random value each cycle
    }
  }
  /** Query. The last LFO_SCOPE_CYCLES cycles of SIN and SQR drawn from the current phase (live at any rate); light follows SIN. */
  ui(p) {
    const [a, b] = this.traces, uni = p.mode === 1, scale = uni ? 0.5 : 1, offset = uni ? 0.5 : 0;
    for (let k = 0; k < LFO_SCOPE_POINTS; k++) {
      const t = this.phase - LFO_SCOPE_CYCLES * (LFO_SCOPE_POINTS - 1 - k) / LFO_SCOPE_POINTS, f = t - Math.floor(t);
      a[k] = Math.sin(TWO_PI * f) * scale + offset;
      b[k] = lfoSquare(f, p.pw) * scale + offset;
    }
    this.lights[0] = 0.5 + 0.5 * Math.sin(TWO_PI * this.phase);
    return {scope: this.traces, lights: this.lights};
  }
}

// ---------------------------------------------------------------- ADSR

const ENV_MIN_SECONDS = 0.001;  // shortest stage: a click-free snap
const ENV_DECADES = 4;  // slider spans 1 ms .. 10 s (four decades), even feel in log time
const ATTACK_RATIO_EXP = 0.3;  // attack RC overshoot target at SHAPE 0: the classic analog attack (charges toward 1.3, stops at 1)
const DECAY_RATIO_EXP = 0.0001;  // decay/release RC target below the floor at SHAPE 0: snappy analog exponential (-80 dB at the stage time)
const RATIO_LIN = 100;  // RC target ratio at SHAPE 1: the curve is within 1 % of a straight line
const ADSR_CURVE_POINTS = 128;  // display trace resolution
const ADSR_GAP = 0.1;  // display: width of a stage at its shortest time, relative to the slider span of 1
const ADSR_SUSTAIN_WIDTH = 0.6;  // display: width of the sustain plateau
const IDLE = 0, ATTACK = 1, DECAY = 2, SUSTAIN = 3, RELEASE = 4;  // envelope stages

/**
 * Pure function. Slider position 0..1 to a stage time in seconds (exponential, 1 ms .. 10 s).
 *
 * @example envTime(0) // 0.001
 * @example envTime(0.5) // 0.1
 * @example envTime(1) // 10
 */
export function envTime(v) { return ENV_MIN_SECONDS * Math.pow(10, ENV_DECADES * v); }

/**
 * Pure function. Readout for a time in seconds.
 *
 * @example formatTime(0.0063) // "6.3 ms"
 * @example formatTime(0.25) // "250 ms"
 * @example formatTime(1.2) // "1.20 s"
 */
export function formatTime(s) {
  if (s < 0.01) return `${(s * 1000).toFixed(1)} ms`;
  if (s < 1) return `${Math.round(s * 1000)} ms`;
  return `${s.toFixed(2)} s`;
}

/**
 * Pure function. RC target ratio for a SHAPE (0 = analog exponential, 1 = nearly linear), interpolated in log space.
 *
 * @example shapeRatio(0, 0.0001) // 0.0001
 * @example shapeRatio(0.5, 0.0001) // 0.1
 * @example shapeRatio(1, 0.3) // 100
 */
export function shapeRatio(shape, ratioAtExp) { return ratioAtExp * Math.pow(RATIO_LIN / ratioAtExp, clamp(shape, 0, 1)); }

/**
 * Pure function. Per-sample coefficient of a one-pole RC segment that covers the full 0..1 range in `samples` samples
 * while charging toward a target `ratio` beyond the end (Redmon's analog ADSR formulation).
 *
 * @example rcCoef(48, 0.3) // 0.9699 (a 1 ms attack at 48 kHz)
 * @example rcCoef(48000, 0.0001) // 0.99981 (a 1 s decay)
 */
export function rcCoef(samples, ratio) { return Math.exp(-Math.log((1 + ratio) / ratio) / Math.max(1, samples)); }

/**
 * Pure function. The envelope drawn from its parameters: attack, decay, a sustain plateau, release, as display points
 * 0..1 (left to right). Stage widths follow the slider positions (log time), so short and long stages both read.
 *
 * Args:
 *     a, d, r (number): Slider positions 0..1
 *     s (number): Sustain level 0..1
 *     shape (number): 0 = analog exponential, 1 = linear
 *
 * Returns:
 *     Float32Array(ADSR_CURVE_POINTS)
 *
 * @example adsrPoints(0, 0.5, 0.5, 0.5, 1)[0] // 0 (starts at rest)
 * @example Math.max(...adsrPoints(0.2, 0.6, 0.5, 0.65, 0)) // 0.994 (the point nearest the attack peak)
 * @example adsrPoints(0.2, 0.6, 0.5, 0.65, 0)[64] // 0.5 (on the sustain plateau)
 */
export function adsrPoints(a, d, s, r, shape) {
  const rA = shapeRatio(shape, ATTACK_RATIO_EXP), rD = shapeRatio(shape, DECAY_RATIO_EXP), cA = rA / (1 + rA), cD = rD / (1 + rD);
  const wA = ADSR_GAP + a, wD = ADSR_GAP + d, wR = ADSR_GAP + r, total = wA + wD + ADSR_SUSTAIN_WIDTH + wR;
  const points = new Float32Array(ADSR_CURVE_POINTS), floor = s - rD * (1 - s);
  for (let k = 0; k < ADSR_CURVE_POINTS; k++) {
    let x = total * k / (ADSR_CURVE_POINTS - 1), y;
    if (x < wA) y = (1 + rA) * (1 - Math.pow(cA, x / wA));
    else if ((x -= wA) < wD) y = floor + (1 - floor) * Math.pow(cD, x / wD);
    else if ((x -= wD) < ADSR_SUSTAIN_WIDTH) y = s;
    else y = -rD + (s + rD) * Math.pow(cD, Math.min(1, (x - ADSR_SUSTAIN_WIDTH) / wR));
    points[k] = clamp(y, 0, 1);
  }
  return points;
}

/**
 * Pure function. Where a running envelope sits along the adsrPoints drawing (0..1), from its stage and level; -1 when idle.
 *
 * @example adsrCursor(0, 0, 0.2, 0.6, 0.5, 0.65, 0) // -1 (idle)
 * @example adsrCursor(3, 0.5, 0.2, 0.6, 0.5, 0.65, 0) // 0.553 (middle of the sustain plateau)
 * @example adsrCursor(1, 1, 0.2, 0.6, 0.5, 0.65, 0) // 0.128 (top of the attack)
 */
export function adsrCursor(stage, env, a, d, s, r, shape) {
  if (stage === IDLE) return -1;
  const rA = shapeRatio(shape, ATTACK_RATIO_EXP), rD = shapeRatio(shape, DECAY_RATIO_EXP), logD = Math.log(rD / (1 + rD));
  const wA = ADSR_GAP + a, wD = ADSR_GAP + d, wR = ADSR_GAP + r, total = wA + wD + ADSR_SUSTAIN_WIDTH + wR;
  const floor = s - rD * (1 - s), frac = v => clamp(Number.isFinite(v) ? v : 0, 0, 1);
  let x;
  if (stage === ATTACK) x = wA * frac(Math.log(1 - env / (1 + rA)) / Math.log(rA / (1 + rA)));
  else if (stage === DECAY) x = wA + wD * frac(Math.log((env - floor) / (1 - floor)) / logD);
  else if (stage === SUSTAIN) x = wA + wD + ADSR_SUSTAIN_WIDTH / 2;
  else x = wA + wD + ADSR_SUSTAIN_WIDTH + wR * frac(Math.log((env + rD) / (s + rD)) / logD);
  return x / total;
}

class AdsrDsp {
  /** Command. Idle at level 0. */
  constructor(sampleRate) {
    this.sr = sampleRate; this.env = 0; this.stage = IDLE; this.wasHigh = false;
    this.gate = new Trigger(); this.retrig = new Trigger(); this.end = new PulseGen(sampleRate); this.lights = [0];
  }
  /**
   * Command. Runs the envelope. GATE rising (or RETRIG) starts the attack from the current level (no click); GATE falling
   * releases. An attack started by RETRIG while GATE is low runs to the top, then releases (an AR envelope from triggers).
   */
  process(n, inp, out, p) {
    const {gate, retrig} = inp, {out: o, inv, end} = out, sr = this.sr, s = clamp(p.sustain, 0, 1);
    const rA = shapeRatio(p.shape, ATTACK_RATIO_EXP), rD = shapeRatio(p.shape, DECAY_RATIO_EXP);
    const cA = rcCoef(envTime(p.attack) * sr, rA), cD = rcCoef(envTime(p.decay) * sr, rD), cR = rcCoef(envTime(p.release) * sr, rD);
    const bA = (1 + rA) * (1 - cA), bD = (s - rD * (1 - s)) * (1 - cD), bR = -rD * (1 - cR);
    let env = this.env, stage = this.stage;
    for (let i = 0; i < n; i++) {
      const rose = this.gate.process(gate[i]), high = this.gate.high, re = this.retrig.process(retrig[i]);
      if (rose || re) stage = ATTACK;
      else if (this.wasHigh && !high && stage !== IDLE) stage = RELEASE;
      this.wasHigh = high;
      if (stage === ATTACK) { env = bA + env * cA; if (env >= 1) { env = 1; stage = high ? DECAY : RELEASE; } }
      else if (stage === DECAY) { env = bD + env * cD; if (env <= s) { env = s; stage = SUSTAIN; } }
      else if (stage === SUSTAIN) env = s;
      else if (stage === RELEASE) { env = bR + env * cR; if (env <= 0) { env = 0; stage = IDLE; this.end.fire(); } }
      o[i] = env; inv[i] = 1 - env; end[i] = this.end.process();
    }
    this.env = env; this.stage = stage;
  }
  /** Query. The envelope shape with a cursor at the running position; the light follows the level. */
  ui(p) {
    this.lights[0] = this.env;
    return {
      curve: {points: adsrPoints(p.attack, p.decay, p.sustain, p.release, p.shape), cursor: adsrCursor(this.stage, this.env, p.attack, p.decay, p.sustain, p.release, p.shape)},
      lights: this.lights,
    };
  }
}

// ---------------------------------------------------------------- Sample and hold

const SLEW_MAX_SECONDS = 2;  // glide time constant at full SLEW: slow enough for drifting pads
const FLASH_SECONDS = 0.08;  // a trigger light's glow: visible at 30 frames a second, separate at fast clocks
const SH_SCOPE_POINTS = 128;  // display trace resolution
const SH_SCOPE_SECONDS = 2;  // history the display shows: a few steps of a typical clock

/**
 * Pure function. SLEW knob 0..1 to a glide time constant in seconds (squared, so the low half is fine control).
 *
 * @example slewTime(0) // 0 (no glide)
 * @example slewTime(0.5) // 0.5
 * @example slewTime(1) // 2
 */
export function slewTime(v) { return v * v * SLEW_MAX_SECONDS; }

class ShDsp {
  /** Command. Two channels holding 0, each with its own noise source. */
  constructor(sampleRate) {
    this.sr = sampleRate; this.rng = [new Rng(), new Rng()]; this.held = new Float64Array(2); this.flash = new Float64Array(2);
    this.trig = [new Trigger(), new Trigger()]; this.glide = [new OnePole(), new OnePole()];
    this.flashFall = Math.exp(-128 / (FLASH_SECONDS * sampleRate));  // per 128-sample block
    this.ring = [new Float32Array(SH_SCOPE_POINTS), new Float32Array(SH_SCOPE_POINTS)]; this.ringPos = 0; this.count = 0;
    this.skip = Math.max(1, Math.round(SH_SCOPE_SECONDS * sampleRate / SH_SCOPE_POINTS));
  }
  /** Command. Samples IN (white noise when unpatched) on TRIG rising edges; TRIG 2 follows TRIG 1 when unpatched. */
  process(n, inp, out, p, ctx) {
    const c = ctx.connected;
    this.channel(0, n, c.in1 ? inp.in1 : null, inp.trig1, out.out1, p.slew1);
    this.channel(1, n, c.in2 ? inp.in2 : null, c.trig2 ? inp.trig2 : inp.trig1, out.out2, p.slew2);
    for (let i = 0; i < n; i++) {
      if (++this.count < this.skip) continue;
      this.count = 0; this.ring[0][this.ringPos] = out.out1[i]; this.ring[1][this.ringPos] = out.out2[i];
      this.ringPos = (this.ringPos + 1) % SH_SCOPE_POINTS;
    }
  }
  /** Command. One channel: hold `x` (or fresh noise when x is null) on each rising edge of `tr`, glide into `o`. */
  channel(ch, n, x, tr, o, slew) {
    const trig = this.trig[ch], glide = this.glide[ch], rng = this.rng[ch];
    glide.setTime(slewTime(slew), this.sr);
    this.flash[ch] *= this.flashFall;
    for (let i = 0; i < n; i++) {
      if (trig.process(tr[i])) { this.held[ch] = x ? x[i] : rng.bipolar(); this.flash[ch] = 1; }
      o[i] = glide.process(this.held[ch]);
    }
  }
  /** Query. Both outputs over the last SH_SCOPE_SECONDS (oldest left); lights glow after each trigger. */
  ui() {
    const traces = this.ring.map(r => { const t = new Float32Array(SH_SCOPE_POINTS); for (let k = 0; k < SH_SCOPE_POINTS; k++) t[k] = r[(this.ringPos + k) % SH_SCOPE_POINTS]; return t; });
    return {scope: traces, lights: [this.flash[0], this.flash[1]]};
  }
}

// ---------------------------------------------------------------- Chance (random and Turing-style looping sequence)

const RANGE_MAX = 3;  // volts spanned at full RANGE: three octaves of pitch into a quantizer
const REGISTER_BITS = 16;  // shift register width: the longest loop
const LENGTH_MIN = 2;  // shortest loop that still alternates
const DAC_BITS = 8;  // register bits read as the LOOP voltage (as on the Turing Machine): 256 levels
const DAC_MASK = (1 << DAC_BITS) - 1;
const REGISTER_MASK = (1 << REGISTER_BITS) - 1;
const DEFAULT_PERIOD_SECONDS = 0.5;  // assumed clock period before two edges have been seen

/**
 * Pure function. One step of a looping shift register (Turing-machine style): the bit leaving the loop (bit len-1)
 * re-enters at bit 0, or `newBit` does when `replace` is true.
 *
 * Args:
 *     reg (number): Register, REGISTER_BITS bits, bit 0 newest
 *     len (number): Loop length in steps, LENGTH_MIN..REGISTER_BITS
 *     replace (boolean): Take newBit instead of the recycled bit
 *     newBit (number): 0 or 1
 *
 * @example stepRegister(0b1, 2, false, 0) // 0b10 (= 2)
 * @example stepRegister(0b10, 2, false, 0) // 0b101 (= 5): the pattern 1, 0 loops
 * @example stepRegister(0b10, 2, true, 0) // 0b100 (= 4): a new bit broke the loop
 */
export function stepRegister(reg, len, replace, newBit) {
  const bit = replace ? newBit : (reg >> (len - 1)) & 1;
  return ((reg << 1) | bit) & REGISTER_MASK;
}

/**
 * Pure function. The LOOP value of a register: its low DAC_BITS bits as a bipolar number -1..1.
 *
 * @example registerValue(0) // -1
 * @example registerValue(0xff) // 1
 * @example registerValue(0x180) // -0.0039 (only the low 8 bits count: 0x80 = 128/255)
 */
export function registerValue(reg) { return (reg & DAC_MASK) / DAC_MASK * 2 - 1; }

/**
 * Pure function. Cosine glide from a to b as x goes 0..1 (zero slope at both ends, so steps join smoothly).
 *
 * @example cosineGlide(-1, 1, 0.5) // 0
 * @example cosineGlide(0, 1, 0.25) // 0.146
 * @example cosineGlide(0, 1, 2) // 1 (holds past the end)
 */
export function cosineGlide(a, b, x) { return a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * clamp(x, 0, 1))); }

class ChanceDsp {
  /** Command. A random register (so the loop plays a melody at once), the internal clock at phase 0. */
  constructor(sampleRate) {
    this.sr = sampleRate; this.rng = new Rng(); this.trig = new Trigger(); this.clockPhase = 0;
    this.reg = (this.rng.next() * (REGISTER_MASK + 1)) >>> 0; this.pos = 0; this.len = 8;
    this.step = this.rng.bipolar(); this.from = this.step; this.loop = registerValue(this.reg); this.smooth = this.step;
    this.since = 0; this.period = DEFAULT_PERIOD_SECONDS * sampleRate; this.gateLeft = 0; this.flash = 0;
    this.minGate = Math.max(1, Math.round(TRIGGER_SECONDS * sampleRate));
    this.flashFall = Math.exp(-128 / (FLASH_SECONDS * sampleRate));
  }
  /**
   * Command. On each clock edge (CLOCK input, or the internal RATE clock when unpatched): a new STEP value, the register
   * steps (a new random bit with probability 1 - LOCK), and GATE opens for half a clock with probability PROB.
   * SMOOTH glides from where it was to the new STEP over one measured clock period.
   */
  process(n, inp, out, p, ctx) {
    const {clock, lock, prob, range} = inp, {step, smooth, gate, loop} = out, ext = ctx.connected.clock, rng = this.rng;
    const len = clamp(Math.round(p.length), LENGTH_MIN, REGISTER_BITS), inc = p.rate / this.sr;
    this.len = len; this.flash *= this.flashFall;
    for (let i = 0; i < n; i++) {
      let edge;
      if (ext) edge = this.trig.process(clock[i]);
      else { this.clockPhase += inc; edge = this.clockPhase >= 1; if (edge) this.clockPhase -= Math.floor(this.clockPhase); }
      this.since++;
      if (edge) {
        if (this.since > 1) this.period = this.since;
        this.since = 0;
        this.from = this.smooth; this.step = rng.bipolar();
        const keep = clamp(p.lock + lock[i], 0, 1), chance = clamp(p.prob + prob[i], 0, 1);  // probabilities: [0, 1] by definition
        this.reg = stepRegister(this.reg, len, rng.next() >= keep, rng.next() < 0.5 ? 1 : 0);
        this.loop = registerValue(this.reg); this.pos = (this.pos + 1) % len;
        if (rng.next() < chance) { this.gateLeft = Math.max(this.minGate, Math.round(this.period / 2)); this.flash = 1; }
      }
      this.smooth = cosineGlide(this.from, this.step, this.since / this.period);
      const half = (p.range + range[i] * RANGE_MAX) / 2;  // outputs span RANGE volts, centred on 0 V
      step[i] = this.step * half; smooth[i] = this.smooth * half; loop[i] = this.loop * half;
      gate[i] = this.gateLeft > 0 ? 1 : 0;
      if (this.gateLeft > 0) this.gateLeft--;
    }
  }
  /** Query. The loop's bits around a ring (each bit in the slot of the step that wrote it), the step and LOOP voltage. */
  ui(p) {
    const len = this.len, hits = new Array(len);
    for (let j = 0; j < len; j++) hits[(this.pos - j + len) % len] = (this.reg >> j) & 1;
    const volts = this.loop * p.range / 2;
    return {ring: {n: len, hits, pos: this.pos}, text: [`${this.pos + 1}/${len} ${volts >= 0 ? "+" : ""}${volts.toFixed(2)} V`], lights: [this.flash]};
  }
}

export const MODULATION = [
  {
    type: "lfo", name: "LFO", title: "Low-frequency oscillator", info: "Five shapes at once, 100 s to 40 Hz, sync and a phase-shifted sine", category: "Modulation", w: 4,
    params: [
      {id: "rate", label: "RATE", kind: "knob", size: 2, at: [0, 2], min: 0.01, max: 40, def: 1, curve: "exp", format: formatRate},
      {id: "mode", label: "MODE", kind: "choice", at: [2, 2], w: 2, options: ["BI ±1", "UNI 0-1"], def: 0},
      {id: "phase", label: "PHASE", kind: "knob", at: [2, 3], min: 0, max: 360, def: 90, format: v => `${Math.round(v)}°`},
      {id: "pw", label: "PW", kind: "knob", at: [3, 3], min: 0, max: 1, def: 0.5, format: pct},
      {id: "cv", label: "CV", kind: "knob", at: [0, 4], min: -1, max: 1, def: 1, bipolar: true, format: v => `${v >= 0 ? "+" : ""}${v.toFixed(2)} oct/V`},
    ],
    inputs: [{id: "rate", label: "RATE", at: [0, 5]}, {id: "sync", label: "SYNC", at: [1, 5]}],
    outputs: [
      {id: "shift", label: "SHIFT", at: [3, 4]}, {id: "sh", label: "S&H", at: [3, 5]},
      {id: "sin", label: "SIN", at: [0, 6]}, {id: "tri", label: "TRI", at: [1, 6]},
      {id: "saw", label: "SAW", at: [2, 6]}, {id: "sqr", label: "SQR", at: [3, 6]},
    ],
    displays: [{kind: "scope", at: [0, 0], w: 4, h: 2}],
    lights: [{at: [2, 4]}],
    dsp: LfoDsp,
  },
  {
    type: "adsr", name: "ADSR", title: "Envelope generator", info: "Analog-style ADSR, 1 ms to 10 s stages, retrigger without clicks", category: "Modulation", w: 4,
    params: [
      {id: "attack", label: "A", kind: "slider", at: [0, 2], h: 3, min: 0, max: 1, def: 0.2, format: v => formatTime(envTime(v))},
      {id: "decay", label: "D", kind: "slider", at: [1, 2], h: 3, min: 0, max: 1, def: 0.6, format: v => formatTime(envTime(v))},
      {id: "sustain", label: "S", kind: "slider", at: [2, 2], h: 3, min: 0, max: 1, def: 0.5, format: pct},
      {id: "release", label: "R", kind: "slider", at: [3, 2], h: 3, min: 0, max: 1, def: 0.65, format: v => formatTime(envTime(v))},
      {id: "shape", label: "SHAPE", kind: "knob", at: [2, 5], min: 0, max: 1, def: 0, format: v => v < 0.005 ? "EXP" : v > 0.995 ? "LIN" : pct(v)},
    ],
    inputs: [{id: "gate", label: "GATE", at: [0, 5]}, {id: "retrig", label: "RETRIG", at: [1, 5]}],
    outputs: [{id: "end", label: "END", at: [1, 6]}, {id: "inv", label: "INV", at: [2, 6]}, {id: "out", label: "OUT", at: [3, 6]}],
    displays: [{kind: "curve", at: [0, 0], w: 4, h: 2}],
    lights: [{at: [3, 5]}],
    dsp: AdsrDsp,
  },
  {
    type: "sh", name: "S&H", title: "Sample and hold", info: "Two channels; samples noise when IN is unpatched, with glide", category: "Modulation", w: 2,
    params: [
      {id: "slew1", label: "SLEW", kind: "knob", at: [0, 2], min: 0, max: 1, def: 0, format: v => v <= 0 ? "OFF" : formatTime(slewTime(v))},
      {id: "slew2", label: "SLEW", kind: "knob", at: [1, 2], min: 0, max: 1, def: 0, format: v => v <= 0 ? "OFF" : formatTime(slewTime(v))},
    ],
    inputs: [
      {id: "in1", label: "IN1", at: [0, 4]}, {id: "in2", label: "IN2", at: [1, 4]},
      {id: "trig1", label: "TRIG1", at: [0, 5]}, {id: "trig2", label: "TRIG2", at: [1, 5]},
    ],
    outputs: [{id: "out1", label: "OUT1", at: [0, 6]}, {id: "out2", label: "OUT2", at: [1, 6]}],
    displays: [{kind: "scope", at: [0, 0], w: 2, h: 2}],
    lights: [{at: [0, 3]}, {at: [1, 3]}],
    dsp: ShDsp,
  },
  {
    type: "chance", name: "CHANCE", title: "Random and looping voltages", info: "Stepped and smooth random, random gates and a Turing-style locking loop", category: "Modulation", w: 4,
    params: [
      {id: "lock", label: "LOCK", kind: "knob", size: 2, at: [2, 0], min: 0, max: 1, def: 0.8, format: v => v >= 0.995 ? "LOCKED" : pct(v)},
      {id: "range", label: "RANGE", kind: "knob", size: 2, at: [0, 2], min: 0, max: RANGE_MAX, def: 2, format: v => `${v.toFixed(2)} V`},
      {id: "prob", label: "PROB", kind: "knob", at: [2, 2], min: 0, max: 1, def: 0.5, format: pct},
      {id: "length", label: "LENGTH", kind: "knob", at: [3, 2], min: LENGTH_MIN, max: REGISTER_BITS, def: 8, step: 1, smooth: false, format: v => `${Math.round(v)} steps`},
      {id: "rate", label: "RATE", kind: "knob", at: [2, 3], min: 0.1, max: 30, def: 2, curve: "exp", format: v => `${formatRate(v)} (int)`},
    ],
    inputs: [
      {id: "clock", label: "CLOCK", at: [0, 5]}, {id: "lock", label: "LOCK", at: [1, 5]},
      {id: "prob", label: "PROB", at: [2, 5]}, {id: "range", label: "RANGE", at: [3, 5]},
    ],
    outputs: [
      {id: "step", label: "STEP", at: [0, 6]}, {id: "smooth", label: "SMOOTH", at: [1, 6]},
      {id: "gate", label: "GATE", at: [2, 6]}, {id: "loop", label: "LOOP", at: [3, 6]},
    ],
    displays: [{kind: "ring", at: [0, 0], w: 2, h: 2}, {kind: "text", at: [0, 4], w: 4, h: 1}],
    lights: [{at: [3, 3]}],
    dsp: ChanceDsp,
  },
];

/** Module definitions: sequencing (see ../registry.js for the format). */
import {Trigger, PulseGen, OnePole, Rng, TRIGGER_SECONDS, clamp, noteName} from "../dsp.js";

const LIGHT_SECONDS = 0.06;  // LED flash decay: a clear blink that still separates 16th notes at 300 BPM
const DEFAULT_CLOCK_SECONDS = 0.125;  // clock period assumed before two edges are measured: 16th notes at 120 BPM
const SUBS = 4;  // the clock's base tick is the 16th note: four ticks per quarter-note beat
const CLOCK_PERIODS = [1, 2, 4, 8, 16];  // x4, x2, x1, /2, /4 outputs: their periods in 16th notes
const MAX_WIDTH = 0.9;  // clock gate width limit: at 100 % a gate would never fall, so the next module would see no edges
const SEQ_STEPS = 16;
const GLEN_TIE = 0.99;  // sequencer gate length at or above this ties consecutive active steps (legato, no retrigger)
const SLIDE_MAX = 0.5;  // seconds of portamento at full SLIDE: a slow Berlin-school glide
const DIVS = [2, 3, 4, 5, 6, 8, 16];  // clock divider outputs
const DIV_WRAP = 240;  // divider count wraps at the least common multiple of DIVS, so every output stays in phase
const EUCLID_MAX = 32;  // longest Euclidean pattern (fits the ring display)
const FWD = 0, REV = 1, PING = 2, RAND = 3;  // sequencer DIR choice indices

/**
 * Pure function. Whether step i of a Euclidean rhythm of n steps and k hits is a hit (Bresenham form; the same
 * necklace as Bjorklund's algorithm, rotated so step 0 is always a hit when k > 0).
 *
 * @example [0, 1, 2, 3, 4, 5, 6, 7].map(i => euclidHit(i, 8, 3)) // [true, false, false, true, false, false, true, false] (tresillo)
 * @example [0, 1, 2, 3].map(i => euclidHit(i, 4, 4)) // [true, true, true, true]
 * @example euclidHit(0, 16, 0) // false
 */
export function euclidHit(i, n, k) {
  return (i * k) % n < k;
}

/**
 * Pure function. Whether hit step i of a Euclidean rhythm (n steps, k hits) is accented, with a accents spread evenly
 * (again Euclidean) over the k hits. Non-hits are never accented.
 *
 * @example [0, 3, 6].map(i => euclidAccent(i, 8, 3, 1)) // [true, false, false]
 * @example [0, 4, 8, 12].map(i => euclidAccent(i, 16, 4, 2)) // [true, false, true, false]
 * @example euclidAccent(1, 8, 3, 3) // false (step 1 is a rest)
 */
export function euclidAccent(i, n, k, a) {
  if (!euclidHit(i, n, k)) return false;
  const j = Math.floor(i * k / n);  // which hit this is, 0..k-1
  return (j * a) % k < a;
}

/**
 * Pure function. Next step of a sequencer moving forward (FWD) or backward (REV) through `len` steps; pos -1 means
 * "just reset", so the next step is the first one. A step beyond a shortened length jumps back into range.
 *
 * @example nextStep(3, 8, FWD) // 4
 * @example nextStep(7, 8, FWD) // 0
 * @example nextStep(-1, 8, REV) // 7
 * @example nextStep(12, 8, REV) // 7
 */
export function nextStep(pos, len, dir) {
  if (dir === REV) return pos <= 0 || pos >= len ? len - 1 : pos - 1;
  return pos < 0 || pos + 1 >= len ? 0 : pos + 1;
}

/**
 * Pure function. Step for pendulum counter k when bouncing through `len` steps without repeating the end steps
 * (counter period 2 * (len - 1)).
 *
 * @example [0, 1, 2, 3, 4, 5, 6].map(k => pendulum(k, 4)) // [0, 1, 2, 3, 2, 1, 0]
 * @example pendulum(5, 1) // 0
 */
export function pendulum(k, len) {
  if (len === 1) return 0;
  const period = 2 * (len - 1), kk = k % period;
  return kk < len ? kk : period - kk;
}

/**
 * Pure function. Exponential decay factor of an LED level over n samples.
 *
 * @example lightDecay(128, 48000) // 0.9565 (one block)
 */
function lightDecay(n, sampleRate) {
  return Math.exp(-n / (LIGHT_SECONDS * sampleRate));
}

/**
 * Near-pure function (mutates its countdown). Gate pulse of any length; a retrigger while high forces a one-sample low
 * so the next module still sees a new edge, unless the pulse is tied (legato).
 *
 * @example const g = new GatePulse(); g.fire(2); [g.process(), g.process(), g.process()] // [1, 1, 0]
 */
class GatePulse {
  /** Command. */
  constructor() { this.left = 0; this.gap = false; }
  /** Command. Start a pulse `samples` long (Infinity = until stop()); tie keeps a high gate high. */
  fire(samples, tie = false) { this.gap = this.left > 0 && !tie; this.left = samples; }
  /** Command. End the pulse now. */
  stop() { this.left = 0; this.gap = false; }
  /** Near-pure function (counts down). Returns 1 while the pulse lasts, else 0. */
  process() {
    if (this.gap) { this.gap = false; return 0; }
    if (this.left > 0) { this.left--; return 1; }
    return 0;
  }
}

/**
 * Near-pure function (measures time between edges). Tracks a clock input's period in samples.
 *
 * @example const m = new ClockMeter(48000); m.edge(); for (let i = 0; i < 6000; i++) m.tick(); m.edge(); m.period // 6000
 */
class ClockMeter {
  /** Command. */
  constructor(sampleRate) { this.period = DEFAULT_CLOCK_SECONDS * sampleRate; this.since = 0; this.seen = false; }
  /** Command. Count one sample. */
  tick() { this.since++; }
  /** Command. A clock edge arrived: the period is the time since the previous edge. */
  edge() { if (this.seen) this.period = Math.max(1, this.since); this.seen = true; this.since = 0; }
}

class ClockDsp {
  /** Command. */
  constructor(sampleRate) {
    this.sr = sampleRate; this.trigLen = Math.max(1, Math.round(TRIGGER_SECONDS * sampleRate));
    this.since = 0; this.nextSub = 1; this.beatCount = 0;  // samples since the beat (fractional carry); next 16th due; beat index mod 4
    this.wasRunning = false; this.wasExt = false;
    this.resetIn = new Trigger(); this.extIn = new Trigger(); this.runIn = new Trigger(); this.resetButton = new Trigger();
    this.ext = new ClockMeter(sampleRate); this.extSeen = false;
    this.gates = CLOCK_PERIODS.map(() => new GatePulse());
    this.thr = new Float64Array(SUBS);  // position in the beat (in 16ths) at which each 16th fires, swing included
    this.rst = new PulseGen(sampleRate); this.light = 0;
    this.period16 = DEFAULT_CLOCK_SECONDS * sampleRate; this.width = 0; this.shift = 0; this.running = false; this.extOn = false;
  }
  /** Command. Fire output j for one tick (a trigger, or a gate of WIDTH times its period; swung 16ths use the short gap). */
  fireOut(j) {
    const span = CLOCK_PERIODS[j] * this.period16 * (j === 0 ? 1 - this.shift : 1);
    this.gates[j].fire(Math.max(this.trigLen, Math.round(this.width * span)));
  }
  /** Command. Quarter-note beat: x4, x2 and x1 fire, /2 and /4 on their beats. */
  fireBeat() {
    this.fireOut(0); this.fireOut(1); this.fireOut(2);
    if ((this.beatCount & 1) === 0) this.fireOut(3);
    if (this.beatCount === 0) this.fireOut(4);
    this.light = 1;
  }
  /** Command. Back to beat one; fires the downbeat now when free-running (an external clock fires it on its next edge). */
  restart() {
    this.rst.fire(); this.since = 0;
    if (this.extOn) { this.beatCount = 3; this.nextSub = SUBS; return; }  // next edge becomes beat 0; no 16ths until then
    this.beatCount = 0; this.nextSub = 1;
    if (this.running) this.fireBeat();
  }
  /** Command. Fire the 16th or beat due at this sample (a beat wraps only when free-running), then count the sample. */
  advance() {
    if (this.nextSub < SUBS && this.since >= this.thr[this.nextSub] * this.period16) {
      this.fireOut(0);
      if (this.nextSub === 2) this.fireOut(1);
      this.nextSub++;
    }
    if (!this.extOn && this.since >= SUBS * this.period16) {
      this.since -= SUBS * this.period16; this.nextSub = 1; this.beatCount = (this.beatCount + 1) & 3;
      this.fireBeat();
    }
    this.since++;
  }
  /** Command. Renders the clock outputs for one block. */
  process(n, inp, out, p, ctx) {
    this.extOn = ctx.connected.ext;
    if (this.extOn !== this.wasExt) { this.wasExt = this.extOn; this.ext.seen = false; this.extSeen = false; if (this.extOn) { this.beatCount = 3; this.nextSub = SUBS; } }
    this.shift = (p.swing - 50) / 50;  // delay of the off-beat 16ths, in 16ths: 0 at 50 %, 0.5 at 75 % (dotted feel)
    this.thr[1] = 1 + this.shift; this.thr[2] = 2; this.thr[3] = 3 + this.shift;
    this.width = clamp(p.width, 0, MAX_WIDTH);
    const internal16 = this.sr * 60 / (p.bpm * SUBS);
    const pressed = this.resetButton.process(p.reset);
    for (let i = 0; i < n; i++) {
      this.runIn.process(inp.run[i]);
      this.running = p.run >= 0.5 && (!ctx.connected.run || this.runIn.high);
      this.period16 = this.extOn && this.extSeen ? this.ext.period / SUBS : internal16;
      const resetEdge = this.resetIn.process(inp.reset[i]) || (pressed && i === 0);
      if (this.running && !this.wasRunning) this.restart();
      else if (resetEdge) this.restart();
      this.wasRunning = this.running;
      const extEdge = this.extOn && this.extIn.process(inp.ext[i]);
      if (this.extOn) this.ext.tick();
      if (extEdge) {
        this.extSeen ||= this.ext.seen;  // a period is known from the second edge on
        this.ext.edge();
        this.period16 = this.extSeen ? this.ext.period / SUBS : internal16;
      }
      if (extEdge && this.running) {
        this.since = 0; this.nextSub = 1; this.beatCount = (this.beatCount + 1) & 3;
        this.fireBeat();
      }
      if (this.running) this.advance();
      out.x4[i] = this.gates[0].process(); out.x2[i] = this.gates[1].process(); out.x1[i] = this.gates[2].process();
      out.d2[i] = this.gates[3].process(); out.d4[i] = this.gates[4].process(); out.rst[i] = this.rst.process();
    }
    this.light *= lightDecay(n, this.sr);
  }
  /** Query. BPM readout and the beat LED. */
  ui(p) {
    const bpm = this.extOn ? (this.extSeen ? 60 * this.sr / this.ext.period : 0) : p.bpm;
    const line = this.extOn && !this.extSeen ? "EXT" : `${Math.round(bpm)} BPM`;
    return {text: this.running ? [line] : [line, "STOP"], lights: [this.light]};
  }
}

class DividerDsp {
  /** Command. */
  constructor(sampleRate) {
    this.sr = sampleRate; this.count = 0; this.clockIn = new Trigger(); this.resetIn = new Trigger();
    this.pulses = DIVS.map(() => new PulseGen(sampleRate)); this.state = new Uint8Array(DIVS.length); this.flash = new Float64Array(DIVS.length);
    this.bufs = DIVS.map(() => null);  // this block's output buffers, by DIVS index
  }
  /** Command. Counts clock edges; each output fires (TRIG) or flips half-way (GATE) every d edges. */
  process(n, inp, out, p) {
    const gateMode = p.mode === 1, bufs = this.bufs;
    for (let j = 0; j < DIVS.length; j++) bufs[j] = out[DIV_IDS[j]];
    for (let i = 0; i < n; i++) {
      if (this.resetIn.process(inp.reset[i])) { this.count = 0; this.state.fill(0); }
      if (this.clockIn.process(inp.clock[i])) {
        for (let j = 0; j < DIVS.length; j++) {
          const k = this.count % DIVS[j];
          this.state[j] = k < DIVS[j] / 2 ? 1 : 0;
          if (k === 0) { this.pulses[j].fire(); this.flash[j] = 1; }
        }
        this.count = (this.count + 1) % DIV_WRAP;
      }
      for (let j = 0; j < DIVS.length; j++) {
        const pulse = this.pulses[j].process();
        bufs[j][i] = gateMode ? this.state[j] : pulse;
      }
    }
    const decay = lightDecay(n, this.sr);
    for (let j = 0; j < DIVS.length; j++) this.flash[j] *= decay;
  }
  /** Query. One LED per output: the gate state (GATE) or a flash per pulse (TRIG). */
  ui(p) { return {lights: p.mode === 1 ? Array.from(this.state) : Array.from(this.flash)}; }
}
const DIV_IDS = DIVS.map(d => `d${d}`);

const SEQ_DEF_PITCH = [0, 12, 7, 3, 10, 7, 15, 12, 0, 12, 7, 5, 3, 7, 10, 14];  // a C minor arpeggio line, so a fresh sequencer plays a melody
const SEQ_DEF_GATE = [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1];  // two rests for a little groove
const S_IDS = SEQ_DEF_PITCH.map((_, k) => `s${k}`), G_IDS = SEQ_DEF_PITCH.map((_, k) => `g${k}`);

class SeqDsp {
  /** Command. */
  constructor(sampleRate) {
    this.sr = sampleRate; this.pos = -1; this.k = 0; this.lastDir = FWD; this.pitch = SEQ_DEF_PITCH[0];
    this.clockIn = new Trigger(); this.resetIn = new Trigger(); this.resetButton = new Trigger();
    this.meter = new ClockMeter(sampleRate); this.gate = new GatePulse(); this.trig = new PulseGen(sampleRate);
    this.glide = new OnePole(); this.rng = new Rng();
  }
  /** Command. Move to the next step and start its gate (or end the gate on a rest). */
  step(p, len, dir) {
    if (dir === PING && this.lastDir !== PING) this.k = Math.max(0, this.pos);  // keep the pendulum where the step is
    this.lastDir = dir;
    if (dir === RAND) this.pos = Math.floor(this.rng.next() * len);
    else if (dir === PING) { this.k = this.pos < 0 ? 0 : this.k + 1; this.pos = pendulum(this.k, len); }
    else this.pos = nextStep(this.pos, len, dir);
    if (p[G_IDS[this.pos]] < 0.5) { this.gate.stop(); return; }
    this.pitch = Math.round(p[S_IDS[this.pos]]);
    const tie = p.glen >= GLEN_TIE;
    this.gate.fire(tie ? Infinity : Math.max(1, Math.round(p.glen * this.meter.period)), tie);
    this.trig.fire();
  }
  /** Command. Renders V/OCT, GATE and TRIG for one block. */
  process(n, inp, out, p) {
    const len = clamp(Math.round(p.len), 1, SEQ_STEPS), dir = p.dir, oct = Math.round(p.oct);
    this.glide.setTime(p.slide * p.slide * SLIDE_MAX, this.sr);
    if (this.pos >= 0 && p[G_IDS[this.pos]] >= 0.5) this.pitch = Math.round(p[S_IDS[this.pos]]);  // a slider move on the playing step is heard at once
    const pressed = this.resetButton.process(p.rst);
    for (let i = 0; i < n; i++) {
      this.meter.tick();
      if (this.resetIn.process(inp.reset[i]) || (pressed && i === 0)) { this.pos = -1; this.k = 0; }
      if (this.clockIn.process(inp.clock[i])) { this.meter.edge(); this.step(p, len, dir); }
      out.voct[i] = this.glide.process(this.pitch / 12 + oct) + inp.transp[i];
      out.gate[i] = this.gate.process(); out.trig[i] = this.trig.process();
    }
  }
  /** Query. Step LEDs (playing step bright, steps inside LENGTH dim) and the current step and note. */
  ui(p) {
    const len = clamp(Math.round(p.len), 1, SEQ_STEPS);
    const lights = S_IDS.map((_, k) => k === this.pos ? 1 : k < len ? 0.12 : 0);
    return {lights, text: [this.pos < 0 ? "RESET" : `STEP ${this.pos + 1}`, noteName(this.pitch + 12 * Math.round(p.oct))]};
  }
}


class EuclidDsp {
  /** Command. */
  constructor(sampleRate) {
    this.clockIn = new Trigger(); this.resetIn = new Trigger();
    this.pos = new Int32Array(2).fill(-1); this.hit = new Uint8Array(2); this.acc = new Uint8Array(2);
  }
  /** Command. Channel c moves one step; its hit and accent flags follow the knobs plus HITS/ROT CV (in steps per volt of 1). */
  step(p, inp, c, i) {
    const steps = clamp(Math.round(p[STEPS_IDS[c]]), 1, EUCLID_MAX);
    const hits = clamp(Math.round(p[HITS_IDS[c]] + inp[HITS_IDS[c]][i] * steps), 0, steps);
    const rot = Math.round(p[ROT_IDS[c]] + inp[ROT_IDS[c]][i] * steps), acc = Math.round(p[ACC_IDS[c]]);
    const pos = nextStep(this.pos[c], steps, FWD), s = (((pos - rot) % steps) + steps) % steps;
    this.pos[c] = pos; this.hit[c] = euclidHit(s, steps, hits) ? 1 : 0; this.acc[c] = euclidAccent(s, steps, hits, acc) ? 1 : 0;
  }
  /** Command. Each clock edge advances both patterns; outputs pass the clock pulse through on hits, accents and rests. */
  process(n, inp, out, p) {
    for (let i = 0; i < n; i++) {
      if (this.resetIn.process(inp.reset[i])) this.pos.fill(-1);
      if (this.clockIn.process(inp.clock[i])) { this.step(p, inp, 0, i); this.step(p, inp, 1, i); }
      const high = this.clockIn.high ? 1 : 0;
      out.trigA[i] = high & this.hit[0]; out.accA[i] = high & this.acc[0]; out.invA[i] = high & (1 - this.hit[0]);
      out.trigB[i] = high & this.hit[1]; out.accB[i] = high & this.acc[1]; out.invB[i] = high & (1 - this.hit[1]);
    }
  }
  /** Query. Both rings: pattern (rotation applied) and the playing step. */
  ui(p) {
    const ring = c => {
      const steps = clamp(Math.round(p[STEPS_IDS[c]]), 1, EUCLID_MAX), hits = clamp(Math.round(p[HITS_IDS[c]]), 0, steps);
      const rot = ((Math.round(p[ROT_IDS[c]]) % steps) + steps) % steps;
      return {n: steps, hits: Array.from({length: steps}, (_, k) => euclidHit((k - rot + steps) % steps, steps, hits) ? 1 : 0), pos: this.pos[c]};
    };
    return {ring: ring(0), ring2: ring(1)};
  }
}
const STEPS_IDS = ["stepsA", "stepsB"], HITS_IDS = ["hitsA", "hitsB"], ROT_IDS = ["rotA", "rotB"], ACC_IDS = ["accA", "accB"];

const pct = v => `${Math.round(v * 100)} %`;
const count = v => `${Math.round(v)}`;
const semisNote = v => noteName(v);

/** Pure function. Param list for the 16 sequencer steps: pitch sliders (rows 1-3) and gate toggles (row 4). */
function seqStepParams() {
  return SEQ_DEF_PITCH.flatMap((pitch, k) => [
    {id: S_IDS[k], label: `${k + 1}`, kind: "slider", at: [k, 1], h: 3, min: 0, max: 24, def: pitch, step: 1, smooth: false, format: semisNote},
    {id: G_IDS[k], label: "ON", kind: "toggle", at: [k, 4], def: SEQ_DEF_GATE[k]},
  ]);
}

/** Pure function. One Euclid channel's knobs (STEPS, HITS, ROT row 3; ACC row 4) at column x0. */
function euclidParams(c, x0, steps, hits, rot, acc) {
  return [
    {id: STEPS_IDS[c], label: "STEPS", kind: "knob", at: [x0, 3], min: 1, max: EUCLID_MAX, def: steps, step: 1, format: count},
    {id: HITS_IDS[c], label: "HITS", kind: "knob", at: [x0 + 1, 3], min: 0, max: EUCLID_MAX, def: hits, step: 1, format: count},
    {id: ROT_IDS[c], label: "ROT", kind: "knob", at: [x0 + 2, 3], min: 0, max: EUCLID_MAX - 1, def: rot, step: 1, format: count},
    {id: ACC_IDS[c], label: "ACC", kind: "knob", at: [x0, 4], min: 0, max: EUCLID_MAX, def: acc, step: 1, format: count},
  ];
}

export const SEQUENCING = [
  {
    type: "clock", name: "CLOCK", title: "Master clock", info: "Tempo, swing, run and reset; 16ths to whole notes", category: "Sequencing", w: 3,
    params: [
      {id: "bpm", label: "BPM", kind: "knob", size: 2, at: [0, 0], min: 20, max: 300, def: 120, curve: "exp", step: 1, format: v => `${Math.round(v)} BPM`},
      {id: "run", label: "RUN", kind: "toggle", at: [2, 0], def: 1},
      {id: "reset", label: "RESET", kind: "button", at: [2, 1], def: 0},
      {id: "swing", label: "SWING", kind: "knob", at: [0, 3], min: 50, max: 75, def: 50, format: v => `${Math.round(v)} %`},
      {id: "width", label: "WIDTH", kind: "knob", at: [1, 3], min: 0, max: MAX_WIDTH, def: 0, format: v => Math.round(v * 100) === 0 ? "TRIG" : pct(v)},
    ],
    inputs: [{id: "ext", label: "EXT", at: [0, 4]}, {id: "reset", label: "RESET", at: [1, 4]}, {id: "run", label: "RUN", at: [2, 4]}],
    outputs: [
      {id: "x4", label: "X4", at: [0, 5]}, {id: "x2", label: "X2", at: [1, 5]}, {id: "x1", label: "X1", at: [2, 5]},
      {id: "d2", label: "/2", at: [0, 6]}, {id: "d4", label: "/4", at: [1, 6]}, {id: "rst", label: "RESET", at: [2, 6]},
    ],
    displays: [{kind: "text", at: [0, 2], w: 3, h: 1}],
    lights: [{at: [2, 3]}],
    dsp: ClockDsp,
  },
  {
    type: "divider", name: "DIV", title: "Clock divider", info: "Divides a clock by 2, 3, 4, 5, 6, 8 and 16", category: "Sequencing", w: 3,
    params: [{id: "mode", label: "MODE", kind: "choice", at: [0, 0], w: 1, options: ["TRIG", "GATE"], def: 0}],
    inputs: [{id: "clock", label: "CLOCK", at: [0, 5]}, {id: "reset", label: "RESET", at: [0, 6]}],
    outputs: DIVS.map((d, j) => ({id: DIV_IDS[j], label: `/${d}`, at: [2, j]})),
    lights: DIVS.map((d, j) => ({at: [1, j]})),
    dsp: DividerDsp,
  },
  {
    type: "seq", name: "SEQ-16", title: "Step sequencer", info: "16 steps of pitch and gate, four directions, slide", category: "Sequencing", w: 16,
    params: [
      ...seqStepParams(),
      {id: "len", label: "STEPS", kind: "knob", at: [0, 5], min: 1, max: SEQ_STEPS, def: SEQ_STEPS, step: 1, format: v => `${Math.round(v)} steps`},
      {id: "dir", label: "DIR", kind: "choice", at: [1, 5], w: 2, options: ["FWD", "REV", "PING", "RAND"], def: FWD},
      {id: "oct", label: "OCT", kind: "knob", at: [3, 5], min: -3, max: 3, def: 0, step: 1, bipolar: true, format: v => `${v >= 0 ? "+" : ""}${Math.round(v)} oct`},
      {id: "glen", label: "GATE", kind: "knob", at: [4, 5], min: 0.05, max: 1, def: 0.5, format: v => v >= GLEN_TIE ? "TIE" : pct(v)},
      {id: "slide", label: "SLIDE", kind: "knob", at: [5, 5], min: 0, max: 1, def: 0, format: v => `${Math.round(v * v * SLIDE_MAX * 1000)} ms`},
      {id: "rst", label: "RESET", kind: "button", at: [6, 5], def: 0},
    ],
    inputs: [{id: "clock", label: "CLOCK", at: [0, 6]}, {id: "reset", label: "RESET", at: [1, 6]}, {id: "transp", label: "TRANSP", at: [2, 6]}],
    outputs: [{id: "voct", label: "V/OCT", at: [13, 6]}, {id: "gate", label: "GATE", at: [14, 6]}, {id: "trig", label: "TRIG", at: [15, 6]}],
    displays: [{kind: "text", at: [7, 5], w: 3, h: 2}],
    lights: S_IDS.map((_, k) => ({at: [k, 0]})),
    dsp: SeqDsp,
  },
  {
    type: "euclid", name: "EUCLID", title: "Euclidean rhythms", info: "Two channels of evenly spread hits, with accents", category: "Sequencing", w: 6,
    params: [...euclidParams(0, 0, 16, 4, 0, 1), ...euclidParams(1, 3, 16, 7, 0, 3)],
    inputs: [
      {id: "hitsA", label: "HITS", at: [1, 4]}, {id: "rotA", label: "ROT", at: [2, 4]},
      {id: "hitsB", label: "HITS", at: [4, 4]}, {id: "rotB", label: "ROT", at: [5, 4]},
      {id: "clock", label: "CLOCK", at: [0, 5]}, {id: "reset", label: "RESET", at: [1, 5]},
    ],
    outputs: [
      {id: "trigA", label: "TRIG", at: [0, 6]}, {id: "accA", label: "ACC", at: [1, 6]}, {id: "invA", label: "INV", at: [2, 6]},
      {id: "trigB", label: "TRIG", at: [3, 6]}, {id: "accB", label: "ACC", at: [4, 6]}, {id: "invB", label: "INV", at: [5, 6]},
    ],
    displays: [{kind: "ring", at: [0, 0], w: 3, h: 3}, {kind: "ring", at: [3, 0], w: 3, h: 3, key: "ring2"}],
    dsp: EuclidDsp,
  },
];

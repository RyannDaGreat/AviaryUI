/** Module definitions: utilities (see ../registry.js for the format). */
import {Trigger, PulseGen, dbToGain, softClip, noteName, NOTE_NAMES} from "../dsp.js";

const FADER_MIN_DB = -60;  // bottom of a fader's travel means silence (−∞ dB)
const FADER_MAX_DB = 6;  // a little boost above unity for quiet sources
const MIX_CHANNELS = 4;
const ATTEN_CHANNELS = 3;
const OFFSET_VOLTS = 5;  // offset range ±5 V: five octaves of pitch, or far past any modulation range
const METER_FULL_VOLTS = 5;  // the attenuverter meter is full at the offset limit
const QUANT_HYST_SEMIS = 0.2;  // a new note must be this much closer than the held one (0.1 st past the midpoint, ~8 mV), so a noisy CV does not chatter
const LIGHT_SECONDS = 0.06;  // LED flash decay: a clear blink per note change

/**
 * Pure function. Transparent below ±1, smooth saturation above, never beyond ±2 (the mixer's gentle bus limiter).
 * Value and slope are continuous at ±1.
 *
 * @example kneeSat(0.5) // 0.5
 * @example kneeSat(1.5) // 1.4658
 * @example kneeSat(-10) // -2
 */
export function kneeSat(x) {
  if (x > 1) return 1 + softClip(x - 1);
  if (x < -1) return -1 - softClip(-1 - x);
  return x;
}

/**
 * Pure function. Fader position in dB to linear gain; the bottom of the travel is silence.
 *
 * @example faderGain(0) // 1
 * @example faderGain(-6) // 0.501
 * @example faderGain(-60) // 0
 */
export function faderGain(db) {
  return db <= FADER_MIN_DB ? 0 : dbToGain(db);
}

/**
 * Pure function. Whether semitone k (from C4) is in the scale `mask` (12 flags, index 0 = the root) built on `root` (0 = C).
 *
 * @example inScale(4, MAJOR_MASK, 0) // true (E is in C major)
 * @example inScale(-11, MAJOR_MASK, 0) // false (C#3)
 */
export function inScale(k, mask, root) {
  return mask[(((k - root) % 12) + 12) % 12] === 1;
}

/**
 * Pure function. Nearest semitone to x (semitones from C4) whose pitch class is in the scale `mask` (12 flags,
 * index 0 = the root) built on `root` (0 = C). Ties go to the lower note.
 *
 * @example nearestInScale(0.4, MAJOR_MASK, 0) // 0 (C)
 * @example nearestInScale(1.2, MAJOR_MASK, 0) // 2 (C# is not in C major, D is)
 * @example nearestInScale(0, MAJOR_MASK, 2) // -1 (C is not in D major; B3 and C#4 tie, the lower wins)
 * @example nearestInScale(-0.7, MAJOR_MASK, 0) // -1 (B3)
 */
export function nearestInScale(x, mask, root) {
  const r = Math.round(x);
  let best = r, bestD = Infinity;
  for (let d = 0; d <= 6; d++) {  // every scale has a note within a tritone of any semitone
    const lo = r - d, hi = r + d;
    if (inScale(lo, mask, root) && Math.abs(x - lo) < bestD) { best = lo; bestD = Math.abs(x - lo); }
    if (inScale(hi, mask, root) && Math.abs(x - hi) < bestD) { best = hi; bestD = Math.abs(x - hi); }
  }
  return best;
}

/**
 * Pure function. Quantize x with hysteresis: keep `held` (a note in the scale) unless the nearest scale note is
 * closer by more than `hyst` semitones.
 *
 * @example quantizeHyst(0.55, 0, CHROMATIC_MASK, 0, 0.2) // 0 (just past the midpoint: stays on C)
 * @example quantizeHyst(0.65, 0, CHROMATIC_MASK, 0, 0.2) // 1 (clearly C#)
 * @example quantizeHyst(0.3, NaN, CHROMATIC_MASK, 0, 0.2) // 0 (nothing held yet)
 */
export function quantizeHyst(x, held, mask, root, hyst) {
  const cand = nearestInScale(x, mask, root);
  if (cand === held || !Number.isFinite(held) || !inScale(held, mask, root)) return cand;
  return Math.abs(x - held) - Math.abs(x - cand) > hyst ? cand : held;
}

/**
 * Pure function. 12 pitch-class flags (index 0 = root) for a scale given as semitone degrees.
 *
 * @example Array.from(scaleMask([0, 4, 7])) // [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0]
 */
export function scaleMask(degrees) {
  const mask = new Uint8Array(12);
  for (const d of degrees) mask[d] = 1;
  return mask;
}

const SCALES = [  // name shown on the SCALE choice, semitone degrees from the root
  ["CHROMA", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]],
  ["MAJOR", [0, 2, 4, 5, 7, 9, 11]],
  ["MINOR", [0, 2, 3, 5, 7, 8, 10]],
  ["DORIAN", [0, 2, 3, 5, 7, 9, 10]],
  ["PHRYG", [0, 1, 3, 5, 7, 8, 10]],
  ["LYDIAN", [0, 2, 4, 6, 7, 9, 11]],
  ["MIXOLY", [0, 2, 4, 5, 7, 9, 10]],
  ["MAJ PEN", [0, 2, 4, 7, 9]],
  ["MIN PEN", [0, 3, 5, 7, 10]],
  ["BLUES", [0, 3, 5, 6, 7, 10]],
  ["WHOLE", [0, 2, 4, 6, 8, 10]],
  ["HUNGAR", [0, 2, 3, 6, 7, 8, 11]],
];
const SCALE_MASKS = SCALES.map(([, degrees]) => scaleMask(degrees));
const CHROMATIC_MASK = SCALE_MASKS[0], MAJOR_MASK = SCALE_MASKS[1];
const DEFAULT_SCALE = 8;  // minor pentatonic: any CV sounds sweet

const IN_IDS = ["in1", "in2", "in3", "in4"], CV_IDS = ["cv1", "cv2", "cv3", "cv4"];
const LEVEL_IDS = ["lvl1", "lvl2", "lvl3", "lvl4"], PAN_IDS = ["pan1", "pan2", "pan3", "pan4"], MUTE_IDS = ["mute1", "mute2", "mute3", "mute4"];

class MixerDsp {
  /** Command. */
  constructor() {
    this.gL = new Float64Array(MIX_CHANNELS); this.gR = new Float64Array(MIX_CHANNELS); this.gM = new Float64Array(MIX_CHANNELS);  // gains reached at the end of the last block
    this.master = 0;
  }
  /** Command. Sums the four channels (fader, equal-power pan, mute, level CV) into L, R and mono MIX. */
  process(n, inp, out, p, ctx) {
    const {left: L, right: R, mix: M} = out;
    L.fill(0); R.fill(0); M.fill(0);
    for (let c = 0; c < MIX_CHANNELS; c++) {
      const g = p[MUTE_IDS[c]] >= 0.5 ? 0 : faderGain(p[LEVEL_IDS[c]]), angle = (p[PAN_IDS[c]] + 1) * Math.PI / 4;
      const tL = g * Math.cos(angle), tR = g * Math.sin(angle);
      let gl = this.gL[c], gr = this.gR[c], gm = this.gM[c];
      const dl = (tL - gl) / n, dr = (tR - gr) / n, dm = (g - gm) / n;  // ramp the gains across the block: no zipper noise, mute without clicks
      this.gL[c] = tL; this.gR[c] = tR; this.gM[c] = g;
      if (!ctx.connected[IN_IDS[c]]) continue;
      const x = inp[IN_IDS[c]], cv = inp[CV_IDS[c]], cvOn = ctx.connected[CV_IDS[c]];
      for (let i = 0; i < n; i++) {
        gl += dl; gr += dr; gm += dm;
        const v = cvOn ? x[i] * Math.max(0, cv[i]) : x[i];  // the CV acts as a VCA: negative voltages close it, never invert
        L[i] += v * gl; R[i] += v * gr; M[i] += v * gm;
      }
    }
    const target = faderGain(p.master), dg = (target - this.master) / n;
    let mg = this.master;
    this.master = target;
    for (let i = 0; i < n; i++) {
      mg += dg;
      L[i] = kneeSat(L[i] * mg); R[i] = kneeSat(R[i] * mg); M[i] = kneeSat(M[i] * mg);
    }
  }
}

const A_IDS = ["att1", "att2", "att3"], O_IDS = ["off1", "off2", "off3"], AIN_IDS = ["in1", "in2", "in3"], AOUT_IDS = ["out1", "out2", "out3"];

class AttenDsp {
  /** Command. */
  constructor() { this.att = new Float64Array(ATTEN_CHANNELS); this.off = new Float64Array(ATTEN_CHANNELS); this.last = new Float64Array(ATTEN_CHANNELS); }
  /** Command. OUT = IN × ATTEN + OFFSET per channel; an unpatched IN reads 1 V, so the channel is a voltage source. */
  process(n, inp, out, p, ctx) {
    for (let c = 0; c < ATTEN_CHANNELS; c++) {
      const x = inp[AIN_IDS[c]], patched = ctx.connected[AIN_IDS[c]], y = out[AOUT_IDS[c]];
      let a = this.att[c], o = this.off[c];
      const da = (p[A_IDS[c]] - a) / n, dof = (p[O_IDS[c]] - o) / n;  // ramp across the block: clean on audio
      for (let i = 0; i < n; i++) { a += da; o += dof; y[i] = (patched ? x[i] : 1) * a + o; }
      this.att[c] = a; this.off[c] = o; this.last[c] = y[n - 1];
    }
  }
  /** Query. One meter bar per channel: |OUT| relative to 5 V. */
  ui() { return {meter: Array.from(this.last, v => Math.min(1, Math.abs(v) / METER_FULL_VOLTS))}; }
}

const SEMI_GRID = 1e6;  // input semitones are rounded to 1e-6: float32 V/OCT values (e.g. 14/12 V) then hit scale ties exactly, so "ties go low" holds

/**
 * Pure function. Semitones of a V/OCT voltage, rounded to a micro-semitone so float32 error cannot break a tie.
 *
 * @example voltToSemis(Math.fround(14 / 12)) // 14
 * @example voltToSemis(0.5) // 6
 */
export function voltToSemis(volts) {
  return Math.round(volts * 12 * SEMI_GRID) / SEMI_GRID;
}

class QuantDsp {
  /** Command. */
  constructor(sampleRate) {
    this.sr = sampleRate; this.note = NaN; this.trigIn = new Trigger(); this.pulse = new PulseGen(sampleRate); this.light = 0; this.oct = 0;
    this.lastIn = NaN; this.lastMask = -1; this.lastRoot = -1;  // continuous mode recomputes only when these change (a held CV costs nothing)
  }
  /** Command. Quantizes IN to the scale: continuously (with hysteresis), or on each TRIG edge when TRIG is patched. */
  process(n, inp, out, p, ctx) {
    const mask = SCALE_MASKS[p.scale], root = Math.round(p.root), triggered = ctx.connected.trig;
    this.oct = Math.round(p.oct);
    for (let i = 0; i < n; i++) {
      const v = inp.in[i];
      if (triggered) {
        if (this.trigIn.process(inp.trig[i])) { this.note = nearestInScale(voltToSemis(v), mask, root); this.pulse.fire(); this.light = 1; }
        else if (!Number.isFinite(this.note)) this.note = nearestInScale(voltToSemis(v), mask, root);
      } else if (v !== this.lastIn || mask !== this.lastMask || root !== this.lastRoot) {
        this.lastIn = v; this.lastMask = mask; this.lastRoot = root;
        const q = quantizeHyst(voltToSemis(v), this.note, mask, root, QUANT_HYST_SEMIS);
        if (q !== this.note) { this.note = q; this.pulse.fire(); this.light = 1; }
      }
      out.out[i] = this.note / 12 + this.oct;
      out.trig[i] = this.pulse.process();
    }
    this.light *= Math.exp(-n / (LIGHT_SECONDS * this.sr));
  }
  /** Query. Current note name and the note-change LED. */
  ui() { return {text: [Number.isFinite(this.note) ? noteName(this.note + 12 * this.oct) : "--"], lights: [this.light]}; }
}

const db = v => v <= FADER_MIN_DB ? "−∞ dB" : `${v >= 0 ? "+" : ""}${v.toFixed(1)} dB`;
const pct = v => `${Math.round(v * 100)} %`;
const pan = v => Math.abs(v) < 0.005 ? "C" : `${v < 0 ? "L" : "R"} ${Math.round(Math.abs(v) * 100)}`;
const volts = v => `${v >= 0 ? "+" : ""}${v.toFixed(2)} V`;

export const UTILITIES = [
  {
    type: "mixer", name: "MIXER", title: "Stereo mixer", info: "Four channels with faders, pan, mute and level CV", category: "Utilities", w: 5,
    params: [
      ...IN_IDS.flatMap((_, c) => [
        {id: LEVEL_IDS[c], label: `CH ${c + 1}`, kind: "slider", at: [c, 0], h: 3, min: FADER_MIN_DB, max: FADER_MAX_DB, def: 0, unit: "dB", format: db},
        {id: PAN_IDS[c], label: "PAN", kind: "knob", at: [c, 3], min: -1, max: 1, def: 0, bipolar: true, format: pan},
        {id: MUTE_IDS[c], label: "MUTE", kind: "toggle", at: [c, 4], def: 0},
      ]),
      {id: "master", label: "MAIN", kind: "slider", at: [4, 0], h: 3, min: FADER_MIN_DB, max: FADER_MAX_DB, def: 0, unit: "dB", format: db},
    ],
    inputs: [...IN_IDS.map((id, c) => ({id, label: `IN ${c + 1}`, at: [c, 5]})), ...CV_IDS.map((id, c) => ({id, label: "CV", at: [c, 6]}))],
    outputs: [{id: "left", label: "L", at: [4, 4]}, {id: "right", label: "R", at: [4, 5]}, {id: "mix", label: "MIX", at: [4, 6]}],
    dsp: MixerDsp,
  },
  {
    type: "atten", name: "ATTEN", title: "Attenuverter and offset", info: "Scale, invert and offset three signals, or make steady voltages", category: "Utilities", w: 3,
    params: A_IDS.flatMap((id, c) => [
      {id, label: "ATTEN", kind: "knob", at: [c, 0], min: -1, max: 1, def: 1, bipolar: true, format: pct},
      {id: O_IDS[c], label: "OFFSET", kind: "knob", at: [c, 1], min: -OFFSET_VOLTS, max: OFFSET_VOLTS, def: 0, bipolar: true, format: volts},
    ]),
    inputs: AIN_IDS.map((id, c) => ({id, label: "IN", at: [c, 5]})),
    outputs: AOUT_IDS.map((id, c) => ({id, label: "OUT", at: [c, 6]})),
    displays: [{kind: "meter", at: [0, 2], w: 3, h: 3}],
    dsp: AttenDsp,
  },
  {
    type: "quant", name: "QUANT", title: "Quantizer", info: "Snaps pitch CV to the notes of a scale", category: "Utilities", w: 2,
    params: [
      {id: "scale", label: "SCALE", kind: "choice", at: [0, 1], w: 2, options: SCALES.map(([name]) => name), def: DEFAULT_SCALE},
      {id: "root", label: "ROOT", kind: "knob", size: 2, at: [0, 2], min: 0, max: 11, def: 0, step: 1, format: v => NOTE_NAMES[Math.round(v)]},
      {id: "oct", label: "OCT", kind: "knob", at: [0, 4], min: -3, max: 3, def: 0, step: 1, bipolar: true, format: v => `${v >= 0 ? "+" : ""}${Math.round(v)} oct`},
    ],
    inputs: [{id: "in", label: "IN", at: [0, 5]}, {id: "trig", label: "TRIG", at: [1, 5]}],
    outputs: [{id: "out", label: "OUT", at: [0, 6]}, {id: "trig", label: "TRIG", at: [1, 6]}],
    displays: [{kind: "text", at: [0, 0], w: 2, h: 1}],
    lights: [{at: [1, 4]}],
    dsp: QuantDsp,
  },
];

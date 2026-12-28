/** Module definitions: input and output (see ../registry.js for the format). */
import {softClip, midiToVolt, PulseGen, OnePole} from "../dsp.js";

const METER_FALL_SECONDS = 0.3;  // meter peak decay: readable, still lively
const OUTPUT_HEADROOM = 0.8;  // the limiter's knee: a patch at full level peaks just under 0 dBFS

class OutputDsp {
  constructor(sampleRate) { this.peak = [0, 0]; this.fall = Math.exp(-128 / (METER_FALL_SECONDS * sampleRate)); this.gain = new OnePole(); this.gain.setTime(0.02, sampleRate); }
  process(n, inp, out, p, ctx) {
    const {left: L, right: R} = inp, rightIn = ctx.connected.right ? R : L;  // R follows L when only L is patched
    const {left, right} = ctx.master;
    const target = p.mute ? 0 : p.level * p.level;  // squared: the knob feels even in loudness
    let pl = 0, pr = 0;
    for (let i = 0; i < n; i++) {
      const g = this.gain.process(target);
      const l = OUTPUT_HEADROOM * softClip(L[i] * g / OUTPUT_HEADROOM), r = OUTPUT_HEADROOM * softClip(rightIn[i] * g / OUTPUT_HEADROOM);
      left[i] += l; right[i] += r;
      pl = Math.max(pl, Math.abs(l)); pr = Math.max(pr, Math.abs(r));
    }
    this.peak = [Math.max(pl, this.peak[0] * this.fall), Math.max(pr, this.peak[1] * this.fall)];
  }
  ui() { return {meter: this.peak.map(v => Math.min(1, v / OUTPUT_HEADROOM))}; }
}

const GLIDE_MAX = 2;  // seconds of portamento at full GLIDE

class KeyboardDsp {
  constructor(sampleRate) {
    this.sr = sampleRate; this.held = []; this.note = 60; this.velocity = 0; this.volts = 0;
    this.trig = new PulseGen(sampleRate); this.glide = new OnePole();
  }
  /** Command. {type: "note", note, velocity 0..1, on} from the panel keys, the computer keyboard or MIDI; last note wins. */
  message(data) {
    if (data.type === "allOff") { this.held = []; return; }
    if (data.type !== "note") return;
    this.held = this.held.filter(k => k !== data.note);
    if (data.on) { this.held.push(data.note); this.note = data.note; this.velocity = data.velocity ?? 0.8; this.trig.fire(); }
    else if (this.held.length) this.note = this.held[this.held.length - 1];
  }
  process(n, inp, out, p) {
    const target = midiToVolt(this.note) + p.oct;
    this.glide.setTime(p.glide * p.glide * GLIDE_MAX, this.sr);
    const gate = this.held.length ? 1 : 0;
    for (let i = 0; i < n; i++) {
      out.voct[i] = this.glide.process(target);
      out.gate[i] = gate; out.vel[i] = this.velocity; out.trig[i] = this.trig.process();
    }
  }
  ui(p) { return {keys: {notes: this.held.slice()}, lights: [this.held.length ? 1 : 0]}; }
}

export const IO = [
  {
    type: "keys", name: "KEYS", title: "Keyboard and MIDI", info: "Play with the mouse, the computer keyboard or a MIDI keyboard", category: "Input & output", w: 9,
    params: [
      {id: "oct", label: "OCT", kind: "knob", at: [0, 4], min: -3, max: 3, def: 0, step: 1, bipolar: true, format: v => `${v >= 0 ? "+" : ""}${v} oct`},
      {id: "glide", label: "GLIDE", kind: "knob", at: [1, 4], min: 0, max: 1, def: 0, format: v => `${(v * v * GLIDE_MAX).toFixed(2)} s`},
    ],
    inputs: [],
    outputs: [
      {id: "voct", label: "V/OCT", at: [5, 4]}, {id: "gate", label: "GATE", at: [6, 4]},
      {id: "vel", label: "VEL", at: [7, 4]}, {id: "trig", label: "TRIG", at: [8, 4]},
    ],
    displays: [{kind: "keys", at: [0, 0], w: 9, h: 4}],
    lights: [{at: [2, 4]}],
    dsp: KeyboardDsp,
  },
  {
    type: "output", name: "OUTPUT", title: "Audio output", info: "Sends the patch to your speakers and the recorder", category: "Input & output", w: 3,
    params: [
      {id: "level", label: "LEVEL", kind: "knob", size: 2, at: [0, 0], min: 0, max: 1, def: 0.7, format: v => v <= 0 ? "−∞ dB" : `${(40 * Math.log10(v)).toFixed(1)} dB`},
      {id: "mute", label: "MUTE", kind: "toggle", at: [2, 0], def: 0},
    ],
    inputs: [{id: "left", label: "L", at: [0, 6]}, {id: "right", label: "R", at: [1, 6]}],
    outputs: [],
    displays: [{kind: "meter", at: [0, 2], w: 3, h: 4}],
    dsp: OutputDsp,
  },
];

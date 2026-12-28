/** Module definitions: scopes (see ../registry.js for the format). */
import {ScopeBuffer, fft} from "../dsp.js";

const SCOPE_POINTS = 256;  // trace points across the oscilloscope display
const FFT_SIZE = 4096;  // 11.7 Hz bins at 48 kHz: enough to separate bass notes
const SPECTRUM_BARS = 96;  // log-spaced bars from SPECTRUM_LOW_HZ to SPECTRUM_HIGH_HZ
const SPECTRUM_LOW_HZ = 20;  // the audible band
const SPECTRUM_HIGH_HZ = 20000;
const SPECTRUM_FLOOR_DB = -90;  // bottom of the display; quieter bins draw nothing
const SPECTRUM_FALL = 0.82;  // per-frame decay of a bar, so peaks linger long enough to read

/**
 * Pure function. Frequency of the edge of a log-spaced bar.
 *
 * @example barEdgeHz(0, 96) // 20
 * @example barEdgeHz(96, 96) // 20000
 * @example barEdgeHz(48, 96) // 632.5 (the geometric middle)
 */
export function barEdgeHz(i, bars) {
  return SPECTRUM_LOW_HZ * Math.pow(SPECTRUM_HIGH_HZ / SPECTRUM_LOW_HZ, i / bars);
}

class ScopeDsp {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.a = new ScopeBuffer(SCOPE_POINTS); this.b = new ScopeBuffer(SCOPE_POINTS);
    this.count = 0; this.acc = 0;
  }
  process(n, inp, out, p) {
    const {a, b} = inp, skip = Math.max(1, Math.round(p.time * this.sr / SCOPE_POINTS));
    for (let i = 0; i < n; i++) {
      out.a[i] = a[i]; out.b[i] = b[i];
      if (++this.count >= skip) { this.count = 0; this.a.push(a[i] * p.gaina); this.b.push(b[i] * p.gainb); }
    }
  }
  ui(p) {
    return {scope: [this.a.snapshot(), this.b.snapshot()]};
  }
}

class SpectrumDsp {
  constructor(sampleRate) {
    this.sr = sampleRate; this.ring = new Float32Array(FFT_SIZE); this.pos = 0;
    this.re = new Float32Array(FFT_SIZE); this.im = new Float32Array(FFT_SIZE);
    this.window = Float32Array.from({length: FFT_SIZE}, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / FFT_SIZE));
    this.bars = new Float32Array(SPECTRUM_BARS);
    const binHz = sampleRate / FFT_SIZE;
    this.edges = Int32Array.from({length: SPECTRUM_BARS + 1}, (_, i) => Math.round(barEdgeHz(i, SPECTRUM_BARS) / binHz));
  }
  process(n, inp, out) {
    const x = inp.in;
    for (let i = 0; i < n; i++) { out.out[i] = x[i]; this.ring[this.pos] = x[i]; this.pos = (this.pos + 1) % FFT_SIZE; }
  }
  ui(p) {
    const {re, im, ring, window, edges, bars} = this;
    for (let i = 0; i < FFT_SIZE; i++) { re[i] = ring[(this.pos + i) % FFT_SIZE] * window[i] * p.gain; im[i] = 0; }
    fft(re, im);
    const norm = 4 / FFT_SIZE;  // Hann window (gain 1/2) and one-sided spectrum (x2): a full-scale sine reads 0 dB
    for (let b = 0; b < SPECTRUM_BARS; b++) {
      let peak = 0;
      const lo = Math.max(1, edges[b]), hi = Math.max(lo, edges[b + 1] - 1);
      for (let k = lo; k <= hi && k < FFT_SIZE / 2; k++) peak = Math.max(peak, Math.hypot(re[k], im[k]) * norm);
      const db = 20 * Math.log10(Math.max(peak, 1e-9));
      const level = Math.max(0, 1 - db / SPECTRUM_FLOOR_DB);
      bars[b] = Math.max(level, bars[b] * SPECTRUM_FALL);
    }
    return {spectrum: bars.slice()};
  }
}

export const SCOPES = [
  {
    type: "scope", name: "SCOPE", title: "Oscilloscope", info: "Two traces of any signal, triggered on the first", category: "Scopes", w: 6,
    params: [
      {id: "time", label: "TIME", kind: "knob", at: [0, 5], min: 0.001, max: 2, def: 0.02, curve: "exp", format: v => v < 1 ? `${(v * 1000).toFixed(v < 0.01 ? 1 : 0)} ms` : `${v.toFixed(2)} s`},
      {id: "gaina", label: "GAIN A", kind: "knob", at: [1, 5], min: 0.1, max: 10, def: 1, curve: "exp", format: v => `${v.toFixed(2)}x`},
      {id: "gainb", label: "GAIN B", kind: "knob", at: [2, 5], min: 0.1, max: 10, def: 1, curve: "exp", format: v => `${v.toFixed(2)}x`},
    ],
    inputs: [{id: "a", label: "IN A", at: [0, 6]}, {id: "b", label: "IN B", at: [1, 6]}],
    outputs: [{id: "a", label: "THRU A", at: [4, 6]}, {id: "b", label: "THRU B", at: [5, 6]}],
    displays: [{kind: "scope", at: [0, 0], w: 6, h: 5}],
    dsp: ScopeDsp,
  },
  {
    type: "spectrum", name: "SPECTRUM", title: "Spectrum analyser", info: "Live frequency spectrum, 20 Hz to 20 kHz", category: "Scopes", w: 6,
    params: [
      {id: "gain", label: "GAIN", kind: "knob", at: [0, 5], min: 0.1, max: 10, def: 1, curve: "exp", format: v => `${(20 * Math.log10(v)).toFixed(1)} dB`},
    ],
    inputs: [{id: "in", label: "IN", at: [0, 6]}],
    outputs: [{id: "out", label: "THRU", at: [5, 6]}],
    displays: [{kind: "spectrum", at: [0, 0], w: 6, h: 5}],
    dsp: SpectrumDsp,
  },
];


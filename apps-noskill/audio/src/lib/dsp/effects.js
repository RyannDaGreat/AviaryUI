// Penguin Audio DSP effects library. Pure JS, no DOM / Web Audio, so it runs
// in Node and in a browser Web Worker. See docs/dsp-contract.md.
//
// Audio is Float32Array[] (1..2 channels of equal length) plus sample rate.
// Every effect returns NEW arrays and never mutates its input.

import { dbToLin, linToDb, peakOf, rmsOf, copyChans, clamp, resampleLinear, resampleCubic, resampleSinc } from './util.js';
import { eq as eqProcess, eqResponse, EQ_FREQS } from './eq.js';
import { compressor, limiter, noisegate } from './dynamics.js';
import { noisereduction, getNoiseProfile } from './spectral.js';
import { reverb, echo } from './spaces.js';
import { timeStretchWSOLA, pitchShift, tempo, changeSpeed } from './timefx.js';

export {
  dbToLin, linToDb, peakOf, rmsOf, resampleLinear, resampleCubic, resampleSinc,
  timeStretchWSOLA, eqResponse, getNoiseProfile,
};

import { filterDef } from './filters.js';

// ---- parameter helpers -------------------------------------------------------
const range = (key, label, min, max, step, def, unit = '') => ({ key, label, type: 'range', min, max, step, default: def, unit });
const check = (key, label, def) => ({ key, label, type: 'checkbox', default: def });
const FADE_OPTIONS = [
  { value: 'linear', label: 'Linear' },
  { value: 'exponential', label: 'Exponential' },
  { value: 'logarithmic', label: 'Logarithmic' },
  { value: 'scurve', label: 'S-curve' },
];
const fadeParam = { key: 'shape', label: 'Shape', type: 'select', default: 'linear', options: FADE_OPTIONS };

// ---- simple effects ----------------------------------------------------------
function amplify(chans, sr, p) {
  let gain = dbToLin(p.gainDb);
  if (!p.allowClip && gain > 1) {
    const pk = peakOf(chans);
    if (pk * gain > 1) gain = Math.max(1, 1 / pk);
  }
  return chans.map((x) => {
    const y = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) y[i] = x[i] * gain;
    return y;
  });
}

function channelMean(x) {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i];
  return x.length ? s / x.length : 0;
}

function normalize(chans, sr, p) {
  const target = dbToLin(p.peakDb);
  const dc = chans.map((x) => (p.removeDC ? channelMean(x) : 0));
  const peaks = chans.map((x, c) => {
    let pk = 0;
    for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i] - dc[c]); if (a > pk) pk = a; }
    return pk;
  });
  const gains = chans.map((_, c) => {
    const pk = p.stereoIndependent ? peaks[c] : Math.max(...peaks);
    return pk > 1e-9 ? target / pk : 1;
  });
  return chans.map((x, c) => {
    const y = new Float32Array(x.length);
    const g = gains[c], d = dc[c];
    for (let i = 0; i < x.length; i++) y[i] = (x[i] - d) * g;
    return y;
  });
}

function fadeShape(shape, t) {
  switch (shape) {
    case 'exponential': return (Math.pow(100, t) - 1) / 99;
    case 'logarithmic': return 1 - (Math.pow(100, 1 - t) - 1) / 99;
    case 'scurve': return 0.5 - 0.5 * Math.cos(Math.PI * t);
    default: return t;
  }
}

function fade(chans, shape, out) {
  return chans.map((x) => {
    const n = x.length;
    const y = new Float32Array(n);
    const d = n > 1 ? n - 1 : 1;
    for (let i = 0; i < n; i++) {
      let t = n > 1 ? i / d : 1;
      if (out) t = 1 - t;
      y[i] = x[i] * fadeShape(shape, t);
    }
    return y;
  });
}

function reverse(chans) {
  return chans.map((x) => {
    const n = x.length;
    const y = new Float32Array(n);
    for (let i = 0; i < n; i++) y[i] = x[n - 1 - i];
    return y;
  });
}

function invert(chans) {
  return chans.map((x) => {
    const y = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) y[i] = -x[i];
    return y;
  });
}

function dcremove(chans) {
  return chans.map((x) => {
    const m = channelMean(x);
    const y = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) y[i] = x[i] - m;
    return y;
  });
}

// ---- registry ----------------------------------------------------------------
const defs = [
  {
    id: 'amplify', name: 'Amplify', lengthMode: 'same',
    description: 'Change the volume by a fixed number of decibels. Optionally prevents clipping by limiting the gain.',
    params: [range('gainDb', 'Gain', -40, 40, 0.1, 6, 'dB'), check('allowClip', 'Allow clipping', false)],
    process: (c, sr, p) => amplify(c, sr, p),
  },
  {
    id: 'normalize', name: 'Normalize', lengthMode: 'same',
    description: 'Scale the audio so its peak reaches a target level, optionally removing DC offset first.',
    params: [
      range('peakDb', 'Peak level', -40, 0, 0.1, -1, 'dB'),
      check('removeDC', 'Remove DC offset', true),
      check('stereoIndependent', 'Normalize stereo channels independently', false),
    ],
    process: (c, sr, p) => normalize(c, sr, p),
  },
  {
    id: 'fadein', name: 'Fade In', lengthMode: 'same',
    description: 'Gradually raise the volume from silence to full over the whole selection.',
    params: [{ ...fadeParam }],
    process: (c, sr, p) => fade(c, p.shape, false),
  },
  {
    id: 'fadeout', name: 'Fade Out', lengthMode: 'same',
    description: 'Gradually lower the volume from full to silence over the whole selection.',
    params: [{ ...fadeParam }],
    process: (c, sr, p) => fade(c, p.shape, true),
  },
  {
    id: 'eq', name: 'Graphic EQ', lengthMode: 'same',
    description: '10-band graphic equaliser (31 Hz to 16 kHz) built from cascaded biquad filters.',
    params: [{
      key: 'bands', label: 'Bands', type: 'bands', min: -24, max: 24, step: 0.1,
      default: new Array(10).fill(0), unit: 'dB', freqs: EQ_FREQS.slice(),
    }],
    process: (c, sr, p, h) => eqProcess(c, sr, p, h),
  },
  {
    id: 'compressor', name: 'Compressor', lengthMode: 'same',
    description: 'Reduce dynamic range with a soft-knee, stereo-linked feed-forward compressor.',
    params: [
      range('thresholdDb', 'Threshold', -60, 0, 0.5, -18, 'dB'),
      range('ratio', 'Ratio', 1, 20, 0.1, 3, ':1'),
      range('attackMs', 'Attack', 0.1, 200, 0.1, 10, 'ms'),
      range('releaseMs', 'Release', 10, 2000, 1, 150, 'ms'),
      range('kneeDb', 'Knee', 0, 24, 0.5, 6, 'dB'),
      range('makeupDb', 'Make-up gain', -12, 24, 0.1, 0, 'dB'),
      check('autoMakeup', 'Auto make-up gain', true),
    ],
    process: (c, sr, p, h) => compressor(c, sr, p, h),
  },
  {
    id: 'limiter', name: 'Limiter', lengthMode: 'same',
    description: 'Look-ahead peak limiter. The output never exceeds the ceiling.',
    params: [
      range('ceilingDb', 'Ceiling', -20, 0, 0.1, -1, 'dB'),
      range('releaseMs', 'Release', 1, 500, 1, 50, 'ms'),
      range('lookaheadMs', 'Look-ahead', 0, 10, 0.1, 3, 'ms'),
    ],
    process: (c, sr, p, h) => limiter(c, sr, p, h),
  },
  {
    id: 'noisegate', name: 'Noise Gate', lengthMode: 'same',
    description: 'Attenuate the signal whenever it falls below a threshold.',
    params: [
      range('thresholdDb', 'Threshold', -80, 0, 0.5, -45, 'dB'),
      range('reductionDb', 'Reduction', 0, 80, 1, 40, 'dB'),
      range('attackMs', 'Attack', 0.1, 100, 0.1, 5, 'ms'),
      range('holdMs', 'Hold', 0, 1000, 1, 80, 'ms'),
      range('releaseMs', 'Release', 5, 2000, 1, 150, 'ms'),
    ],
    process: (c, sr, p, h) => noisegate(c, sr, p, h),
  },
  {
    id: 'noisereduction', name: 'Noise Reduction', lengthMode: 'same',
    description: 'Reduce steady background noise using a noise profile captured from a noise-only selection.',
    params: [
      { key: 'profile', label: 'Noise profile', type: 'profile', default: null, required: true },
      range('reductionDb', 'Noise reduction', 0, 48, 1, 12, 'dB'),
      range('sensitivity', 'Sensitivity', 0, 12, 0.5, 6, 'dB'),
      range('smoothing', 'Frequency smoothing', 0, 6, 1, 3, 'bands'),
    ],
    validate: (p) => { if (!p.profile || !p.profile.mean) throw new Error('Noise profile required'); },
    process: (c, sr, p, h) => noisereduction(c, sr, p, h),
  },
  {
    id: 'reverb', name: 'Reverb', lengthMode: 'tail',
    description: 'Freeverb-style room reverberation with pre-delay, damping and stereo width.',
    params: [
      range('roomSize', 'Room size', 0, 100, 1, 60, '%'),
      range('damping', 'Damping', 0, 100, 1, 50, '%'),
      range('wetDb', 'Wet gain', -40, 6, 0.5, -8, 'dB'),
      range('dryDb', 'Dry gain', -40, 6, 0.5, 0, 'dB'),
      range('preDelayMs', 'Pre-delay', 0, 200, 1, 10, 'ms'),
      range('stereoWidth', 'Stereo width', 0, 100, 1, 100, '%'),
      check('tail', 'Include reverb tail', true),
    ],
    process: (c, sr, p, h) => reverb(c, sr, p, h),
  },
  {
    id: 'echo', name: 'Echo', lengthMode: 'tail',
    description: 'Repeating echoes with adjustable delay and decay; optional ping-pong for stereo.',
    params: [
      range('delayMs', 'Delay', 1, 2000, 1, 350, 'ms'),
      range('decay', 'Decay', 0, 95, 1, 45, '%'),
      check('pingPong', 'Ping-pong (stereo)', false),
      check('tail', 'Include echo tail', true),
    ],
    process: (c, sr, p, h) => echo(c, sr, p, h),
  },
  {
    id: 'pitchshift', name: 'Pitch Shift', lengthMode: 'same',
    description: 'Change the pitch without changing the duration.',
    params: [range('semitones', 'Shift', -12, 12, 0.1, 3, 'semitones')],
    process: (c, sr, p, h) => pitchShift(c, sr, p.semitones, h),
  },
  {
    id: 'tempo', name: 'Change Tempo', lengthMode: 'change',
    description: 'Speed up or slow down without changing the pitch.',
    params: [range('percent', 'Tempo change', -50, 100, 0.5, 20, '%')],
    process: (c, sr, p, h) => tempo(c, sr, p.percent, h),
  },
  {
    id: 'changespeed', name: 'Change Speed', lengthMode: 'change',
    description: 'Speed up or slow down, changing pitch together with speed (like a turntable).',
    params: [range('percent', 'Speed change', -50, 100, 0.5, 25, '%')],
    process: (c, sr, p, h) => changeSpeed(c, p.percent, h),
  },
  {
    id: 'reverse', name: 'Reverse', lengthMode: 'same',
    description: 'Play the audio backwards.', params: [],
    process: (c) => reverse(c),
  },
  {
    id: 'invert', name: 'Invert', lengthMode: 'same',
    description: 'Flip the polarity of the waveform.', params: [],
    process: (c) => invert(c),
  },
  {
    id: 'dcremove', name: 'Remove DC Offset', lengthMode: 'same',
    description: 'Remove any constant offset from the signal.', params: [],
    process: (c) => dcremove(c),
  },
];

export const EFFECTS = {};
defs.push(filterDef);
for (const d of defs) EFFECTS[d.id] = d;

export const EFFECT_ORDER = [
  'amplify', 'normalize', 'fadein', 'fadeout', 'eq', 'filter', 'compressor', 'limiter', 'noisegate',
  'noisereduction', 'reverb', 'echo', 'pitchshift', 'tempo', 'changespeed', 'reverse', 'invert', 'dcremove',
];

function cloneDefault(v) {
  return Array.isArray(v) ? v.slice() : v;
}

export function defaultParams(id) {
  const def = EFFECTS[id];
  if (!def) throw new Error('Unknown effect: ' + id);
  const out = {};
  for (const d of def.params) out[d.key] = cloneDefault(d.default);
  return out;
}

function fillParams(def, params) {
  const src = params || {};
  const out = {};
  for (const d of def.params) {
    let v = src[d.key];
    if (v === undefined || v === null) v = cloneDefault(d.default);
    switch (d.type) {
      case 'range': {
        v = Number(v);
        if (!Number.isFinite(v)) v = d.default;
        v = clamp(v, d.min, d.max);
        break;
      }
      case 'checkbox': v = !!v; break;
      case 'select':
        if (!d.options.some((o) => o.value === v)) v = d.default;
        break;
      case 'bands': {
        const arr = Array.isArray(v) || ArrayBuffer.isView(v) ? Array.from(v) : [];
        v = [];
        for (let i = 0; i < 10; i++) {
          const b = Number(arr[i]);
          v.push(Number.isFinite(b) ? clamp(b, d.min, d.max) : 0);
        }
        break;
      }
      default: break; // 'profile': passed through
    }
    out[d.key] = v;
  }
  return out;
}

export function runEffect(id, chans, sr, params, hooks) {
  const def = EFFECTS[id];
  if (!def) throw new Error('Unknown effect: ' + id);
  const p = fillParams(def, params);
  if (def.validate) def.validate(p);
  if (!chans.length || chans[0].length === 0) return copyChans(chans);
  const out = def.process(chans, sr, p, hooks || {});
  if (hooks && hooks.progress) hooks.progress(1);
  return out;
}

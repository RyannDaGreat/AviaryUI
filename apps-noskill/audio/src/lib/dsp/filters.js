// High-pass / low-pass / notch / mains-hum filters built from RBJ biquads (cascaded Butterworth sections).

const BUTTER_Q = {
  1: [0.7071],
  2: [0.5412, 1.3066],
  3: [0.5176, 0.7071, 1.9319],
};

function biquad(type, f, q, sr) {
  const w0 = (2 * Math.PI * Math.min(f, sr * 0.47)) / sr;
  const cs = Math.cos(w0), alpha = Math.sin(w0) / (2 * q);
  let b0, b1, b2;
  if (type === 'highpass') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = (1 + cs) / 2; }
  else if (type === 'lowpass') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = (1 - cs) / 2; }
  else { b0 = 1; b1 = -2 * cs; b2 = 1; } // notch
  const a0 = 1 + alpha, a1 = -2 * cs, a2 = 1 - alpha;
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

function run(x, stages) {
  const y = new Float32Array(x.length);
  y.set(x);
  for (const [b0, b1, b2, a1, a2] of stages) {
    let z1 = 0, z2 = 0;
    for (let i = 0; i < y.length; i++) {
      const v = y[i];
      const o = b0 * v + z1;
      z1 = b1 * v - a1 * o + z2;
      z2 = b2 * v - a2 * o;
      y[i] = o;
    }
  }
  return y;
}

export function buildStages(p, sr) {
  const stages = [];
  if (p.mode === 'highpass' || p.mode === 'lowpass') {
    for (const q of BUTTER_Q[{ 12: 1, 24: 2, 36: 3 }[p.slope] || 2]) stages.push(biquad(p.mode, p.freq, q, sr));
  } else if (p.mode === 'notch') {
    stages.push(biquad('notch', p.freq, p.q, sr));
  } else {
    // mains hum: fundamental + harmonics
    for (let h = 1; h <= p.harmonics; h++) {
      const f = p.freq * h;
      if (f < sr * 0.45) stages.push(biquad('notch', f, p.q, sr));
    }
  }
  return stages;
}

export const filterDef = {
  id: 'filter',
  name: 'Filter (HP / LP / Notch / Hum)',
  description: 'High-pass (rumble), low-pass (hiss), a single notch, or a mains-hum remover that notches 50/60 Hz and its harmonics.',
  lengthMode: 'same',
  params: [
    { key: 'mode', label: 'Type', type: 'select', default: 'highpass', options: [
      { value: 'highpass', label: 'High-pass (cut rumble)' },
      { value: 'lowpass', label: 'Low-pass (cut hiss)' },
      { value: 'notch', label: 'Notch (single frequency)' },
      { value: 'hum', label: 'Mains hum (fundamental + harmonics)' },
    ] },
    { key: 'freq', label: 'Frequency', type: 'range', min: 20, max: 12000, step: 1, default: 80, unit: 'Hz' },
    { key: 'slope', label: 'Steepness', type: 'select', default: '24', showIf: { key: 'mode', in: ['highpass', 'lowpass'] }, options: [
      { value: '12', label: '12 dB / octave' }, { value: '24', label: '24 dB / octave' }, { value: '36', label: '36 dB / octave' },
    ] },
    { key: 'q', label: 'Notch Q (narrowness)', type: 'range', min: 1, max: 80, step: 1, default: 30, unit: '', showIf: { key: 'mode', in: ['notch', 'hum'] } },
    { key: 'harmonics', label: 'Harmonics', type: 'range', min: 1, max: 10, step: 1, default: 4, unit: '', showIf: { key: 'mode', in: ['hum'] } },
  ],
  process(chans, sr, p, hooks) {
    const stages = buildStages(p, sr);
    const out = [];
    chans.forEach((x, i) => { out.push(run(x, stages)); if (hooks && hooks.progress) hooks.progress((i + 1) / chans.length); });
    return out;
  },
};

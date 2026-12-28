import { NOTE_NAMES, volGain } from './defs.js';

const sign = (v, s) => (v > 0 ? '+' : v < 0 ? '−' : '') + s;

export function fmtParam(def, v) {
  if (v === undefined || v === null || Number.isNaN(v)) return '–';
  const dec = def.dec;
  switch (def.unit) {
    case 'hz':
      return v >= 1000 ? (v / 1000).toFixed(2) + ' kHz' : v >= 100 ? v.toFixed(0) + ' Hz' : v >= 10 ? v.toFixed(1) + ' Hz' : v.toFixed(2) + ' Hz';
    case 's':
      if (v < 0.0095) return (v * 1000).toFixed(1) + ' ms';
      if (v < 1) return (v * 1000).toFixed(0) + ' ms';
      return v.toFixed(v < 10 ? 2 : 1) + ' s';
    case 'pct': return (v * 100).toFixed(0) + '%';
    case 'pct2': return (v * 200).toFixed(0) + '%';
    case 'db': return v.toFixed(0) + ' dB';
    case 'semi': { const r = dec ? +v.toFixed(dec) : Math.round(v); return sign(r, Math.abs(r).toFixed(dec || 0) + ' st'); }
    case 'cents': return sign(Math.round(v), Math.abs(Math.round(v)) + ' ¢');
    case 'oct': return sign(Math.round(v), Math.abs(Math.round(v)) + ' oct');
    case 'bpm': return v.toFixed(dec ?? 0) + ' bpm';
    case 'x': return v.toFixed(2) + '×';
    case 'int': return String(Math.round(v));
    case 'vol': { const g = volGain(v); return g < 0.001 ? '−∞ dB' : (20 * Math.log10(g)).toFixed(1) + ' dB'; }
    case 'num': return v.toFixed(dec ?? 2);
    default: return v.toFixed(dec ?? 2);
  }
}

export function noteName(semi) {
  const n = Math.round(semi) + 60;
  return NOTE_NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
}

// knob value <-> normalised position
export function toNorm(def, v) {
  const { min, max } = def;
  let t;
  if (def.curve === 'exp') t = Math.log(v / min) / Math.log(max / min);
  else if (def.curve === 'pow') t = Math.cbrt((v - min) / (max - min));
  else t = (v - min) / (max - min);
  return Math.min(1, Math.max(0, t));
}
export function fromNorm(def, t) {
  const { min, max } = def;
  t = Math.min(1, Math.max(0, t));
  let v;
  if (def.curve === 'exp') v = min * Math.pow(max / min, t);
  else if (def.curve === 'pow') v = min + (max - min) * t * t * t;
  else v = min + (max - min) * t;
  if (def.step) v = Math.round(v / def.step) * def.step;
  return Math.min(max, Math.max(min, v));
}

// Parse text typed into a readout back to a parameter value (returns NaN if unusable).
export function parseParam(def, text) {
  let s = String(text).trim().toLowerCase().replace('−', '-');
  let mult = 1;
  const m = s.match(/^(-?[\d.]+)\s*([a-z%¢]*)/);
  if (!m) return NaN;
  let v = parseFloat(m[1]);
  const suf = m[2];
  if (Number.isNaN(v)) return NaN;
  switch (def.unit) {
    case 'hz': if (suf === 'k' || suf === 'khz') mult = 1000; break;
    case 's': if (suf === 'ms') mult = 0.001; break;
    case 'pct': mult = 0.01; break;
    case 'pct2': mult = 0.005; break;
    case 'vol': { const g = Math.pow(10, v / 20); return Math.min(def.max, Math.max(def.min, Math.sqrt(g / 1.6))); }
    default: break;
  }
  v *= mult;
  if (def.step) v = Math.round(v / def.step) * def.step;
  return Math.min(def.max, Math.max(def.min, v));
}

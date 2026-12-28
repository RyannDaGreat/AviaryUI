// Colour maps (stops are sRGB hex; LUTs are stored in linear space for three.js vertex colours)
import { Color } from 'three';

export const CMAPS = {
  viridis: ['#440154', '#482878', '#3e4989', '#31688e', '#26828e', '#1f9e89', '#35b779', '#6ece58', '#b5de2b', '#fde725'],
  plasma: ['#0d0887', '#46039f', '#7201a8', '#9c179e', '#bd3786', '#d8576b', '#ed7953', '#fb9f3a', '#fdca26', '#f0f921'],
  magma: ['#000004', '#180f3d', '#440f76', '#721f81', '#9e2f7f', '#cd4071', '#f1605d', '#fd9567', '#fec98d', '#fcfdbf'],
  turbo: ['#30123b', '#4662d7', '#36aaf9', '#1ae4b6', '#72fe5e', '#c7ef34', '#faba39', '#f66b19', '#ca2a04', '#7a0403'],
  ice: ['#0b1d3a', '#17467a', '#2a7bb8', '#4fb3d9', '#8fe0ea', '#e6fbff'],
  coolwarm: ['#3b4cc0', '#7b9ff9', '#c0d4f5', '#f2f2f2', '#f4c5ad', '#ee8468', '#b40426'],
  terrain: ['#2b5a8c', '#3a8f8a', '#6bb36b', '#c8d37a', '#b08a5a', '#8a6b4f', '#f4f4f4'],
  sunset: ['#2d1b69', '#7b2d8e', '#d1467d', '#ff7e5f', '#ffc371'],
};
export const CMAP_NAMES = Object.keys(CMAPS);

const lutCache = new Map();
const LUT_N = 256;

export function getLut(name) {
  let lut = lutCache.get(name);
  if (lut) return lut;
  const stops = (CMAPS[name] || CMAPS.viridis).map((h) => new Color(h));
  lut = new Float32Array(LUT_N * 3);
  for (let i = 0; i < LUT_N; i++) {
    const t = (i / (LUT_N - 1)) * (stops.length - 1);
    const k = Math.min(Math.floor(t), stops.length - 2);
    const f = t - k;
    const a = stops[k], b = stops[k + 1];
    lut[i * 3] = a.r + (b.r - a.r) * f;
    lut[i * 3 + 1] = a.g + (b.g - a.g) * f;
    lut[i * 3 + 2] = a.b + (b.b - a.b) * f;
  }
  lutCache.set(name, lut);
  return lut;
}

export function cmapCss(name) {
  const s = CMAPS[name] || CMAPS.viridis;
  return `linear-gradient(90deg, ${s.join(', ')})`;
}

export function sampleLinear(lut, t, out, off) {
  if (!(t === t)) t = 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const i = Math.round(t * (LUT_N - 1)) * 3;
  out[off] = lut[i]; out[off + 1] = lut[i + 1]; out[off + 2] = lut[i + 2];
}

export function niceStep(range, target = 8) {
  if (!(range > 0)) return 1;
  const raw = range / target;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  const n = m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10;
  return n * p;
}

export function niceTicks(lo, hi, target = 8) {
  const step = niceStep(hi - lo, target);
  const out = [];
  const start = Math.ceil(lo / step - 1e-9) * step;
  for (let v = start; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : +v.toPrecision(12));
  return out;
}

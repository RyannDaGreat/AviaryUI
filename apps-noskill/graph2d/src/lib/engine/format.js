import { P, Poly, isArr } from '../math/values.js';

export function fmtNum(v, sig = 6) {
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v !== 'number') return String(v);
  if (Number.isNaN(v)) return 'undefined';
  if (v === Infinity) return '∞';
  if (v === -Infinity) return '−∞';
  if (v === 0) return '0';
  const a = Math.abs(v);
  let s;
  if (a >= 1e9 || a < 1e-5) {
    return v.toExponential(Math.max(0, sig - 2)).replace(/\.?0+e/, 'e').replace('e+', 'e').replace('-', '−');
  }
  s = String(parseFloat(v.toPrecision(sig)));
  return s.replace('-', '−');
}

export function fmtValue(v, maxItems = 8) {
  if (v === null || v === undefined) return '';
  if (v instanceof P) return `(${fmtNum(v.x)}, ${fmtNum(v.y)})`;
  if (v instanceof Poly) return `polygon (${v.pts.length} points)`;
  if (isArr(v)) {
    const shown = v.slice(0, maxItems).map((x) => fmtValue(x, 0));
    return `[${shown.join(', ')}${v.length > maxItems ? `, … (${v.length})` : ''}]`;
  }
  return fmtNum(v);
}

/** Plain number text for writing back into expressions (no unicode minus). */
export function numText(v, decimals) {
  if (!Number.isFinite(v)) return '0';
  let s;
  if (decimals !== undefined) s = v.toFixed(Math.min(12, Math.max(0, decimals)));
  else s = String(parseFloat(v.toPrecision(10)));
  if (s.includes('.') && !s.includes('e')) s = s.replace(/\.?0+$/, '');
  if (s === '-0' || s === '') s = '0';
  return s;
}

export function niceStep(raw) {
  if (!(raw > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  const f = m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10;
  return f * p;
}

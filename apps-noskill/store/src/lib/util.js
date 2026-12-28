// Small shared helpers.

const nf = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const money = (n) => nf.format(Math.round((Number(n) || 0) * 100) / 100);
export const moneyShort = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');
export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function uid(prefix = 'id') {
  return prefix + '-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
}

export function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';
}

export function debounce(fn, ms = 200) {
  let t;
  const d = (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
  d.cancel = () => clearTimeout(t);
  return d;
}

export function fmtDate(d, opts = { year: 'numeric', month: 'short', day: 'numeric' }) {
  return new Date(d).toLocaleDateString('en-US', opts);
}
export function fmtDateTime(d) {
  return new Date(d).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
}

export const vkey = (colour, size) => `${colour}|${size || ''}`;

export function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many || one + 's'}`;
}

// Pick readable ink (black/white) for a background hex.
export function inkFor(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#fff';
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#14222e' : '#ffffff';
}

export function shade(hex, amt) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const f = (c) => Math.round(clamp(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt), 0, 255));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

export function isTyping(e) {
  const t = e.target;
  if (!t || !t.tagName) return false;
  const n = t.tagName;
  if (n === 'SELECT' || n === 'TEXTAREA' || t.isContentEditable) return true;
  if (n !== 'INPUT') return false;
  return !['checkbox', 'radio', 'button', 'range', 'color', 'file', 'submit'].includes(t.type);
}

// true only for fields where the user is typing text (so Ctrl+Z should stay native)
export function isTextEntry(e) {
  const t = e.target;
  if (!t || !t.tagName) return false;
  if (t.tagName === 'TEXTAREA' || t.isContentEditable) return true;
  if (t.tagName !== 'INPUT') return false;
  return !['checkbox', 'radio', 'button', 'range', 'color', 'file', 'submit'].includes(t.type);
}

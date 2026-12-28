// Small shared helpers (no DOM, no secure-context-only APIs).
let counter = 0;
export function uid(prefix = 'n') {
  counter++;
  return prefix + Date.now().toString(36).slice(-4) + counter.toString(36) + Math.floor(Math.random() * 1296).toString(36);
}
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const round = (v, p = 2) => {
  const k = Math.pow(10, p);
  return Math.round(v * k) / k;
};
export const rad = (d) => (d * Math.PI) / 180;
export const deg = (r) => (r * 180) / Math.PI;
export const clone = (o) => JSON.parse(JSON.stringify(o));
export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function hexToRgb(hex) {
  let h = String(hex || '#000').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length === 4) h = h.slice(0, 3).split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex(r, g, b) {
  const t = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return '#' + t(r) + t(g) + t(b);
}
export function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, mx ? d / mx : 0, mx];
}
export function hsvToRgb(h, s, v) {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
export function mixHex(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
}
const NAMED = {
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00',
  orange: '#ffa500', purple: '#800080', gray: '#808080', grey: '#808080', pink: '#ffc0cb', cyan: '#00ffff',
  magenta: '#ff00ff', lime: '#00ff00', navy: '#000080', teal: '#008080', maroon: '#800000', olive: '#808000',
  silver: '#c0c0c0', aqua: '#00ffff', fuchsia: '#ff00ff', brown: '#a52a2a', gold: '#ffd700', coral: '#ff7f50',
  salmon: '#fa8072', khaki: '#f0e68c', indigo: '#4b0082', violet: '#ee82ee', crimson: '#dc143c', tan: '#d2b48c',
  beige: '#f5f5dc', ivory: '#fffff0', lavender: '#e6e6fa', turquoise: '#40e0d0', skyblue: '#87ceeb',
  steelblue: '#4682b4', darkblue: '#00008b', darkgreen: '#006400', darkred: '#8b0000', lightgray: '#d3d3d3',
  lightgrey: '#d3d3d3', darkgray: '#a9a9a9', darkgrey: '#a9a9a9', whitesmoke: '#f5f5f5', transparent: null,
};
// Parse any CSS colour -> {c:'#rrggbb', a:alpha} or null for none/transparent
export function parseColor(s) {
  if (s == null) return null;
  s = String(s).trim().toLowerCase();
  if (!s || s === 'none' || s === 'transparent') return null;
  if (s[0] === '#') {
    let a = 1;
    let h = s.slice(1);
    if (h.length === 4) { a = parseInt(h[3] + h[3], 16) / 255; h = h.slice(0, 3); }
    if (h.length === 8) { a = parseInt(h.slice(6), 16) / 255; h = h.slice(0, 6); }
    return { c: rgbToHex(...hexToRgb('#' + h)), a };
  }
  let m = s.match(/^rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(/[\s,\/]+/).filter(Boolean).map((v) => (v.endsWith('%') ? (parseFloat(v) * 2.55) : parseFloat(v)));
    let a = 1;
    if (p.length > 3) { a = p[3]; if (/%/.test(m[1].split(/[\s,\/]+/)[3])) a = a / 2.55; }
    return { c: rgbToHex(p[0], p[1], p[2]), a };
  }
  if (NAMED[s] !== undefined) return NAMED[s] ? { c: NAMED[s], a: 1 } : null;
  return { c: '#000000', a: 1 };
}
export function fmt(n) {
  // compact number formatting for SVG output
  const v = Math.round(n * 1000) / 1000;
  return Object.is(v, -0) ? '0' : String(v);
}

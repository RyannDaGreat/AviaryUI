// Procedural pixel art: tiles + sprites. Everything is generated at runtime into small canvases.
// Exports: getTile, getSprite, iconCanvas, ENTITY_SPRITE
import { TS, T, TILE_DEFS, ENT_DEFS, SPRITES } from './defs.js';

// ---------------------------------------------------------------- helpers
function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = false;
  return [c, g];
}
const _rgb = {};
function rgb(c) {
  let v = _rgb[c];
  if (!v) { const n = parseInt(c.slice(1), 16); v = _rgb[c] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  return v;
}
function toHex(r, g, b) {
  const q = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + (0x1000000 + (q(r) << 16) + (q(g) << 8) + q(b)).toString(16).slice(1);
}
const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return toHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };
const lt = (c, t) => mix(c, '#ffffff', t);
const dk = (c, t) => mix(c, '#141830', t);

function hash(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((s | 0) + 1, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const px = (g, x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
const rect = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
function ell(g, cx, cy, rx, ry, c) {
  g.fillStyle = c;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) g.fillRect(x, y, 1, 1);
    }
  }
}
// ellipse with simple 3-tone ball shading. cols = [hi, mid, lo]
function ball(g, cx, cy, rx, ry, cols, opt = {}) {
  const lx = opt.lx ?? -0.55, ly = opt.ly ?? -0.65;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      const d2 = dx * dx + dy * dy;
      if (d2 > 1) continue;
      const l = dx * lx + dy * ly; // negative = lit
      let c = cols[1];
      if (l < -0.55 && d2 < 0.85) c = cols[0];
      else if (l > 0.42 || d2 > 0.96 && l > 0.1) c = cols[2];
      px(g, x, y, c);
    }
  }
}
function inPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function poly(g, pts, c) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  g.fillStyle = c;
  for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
    if (inPoly(pts, x + 0.5, y + 0.5)) g.fillRect(x, y, 1, 1);
  }
}
function line(g, x0, y0, x1, y1, c) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  g.fillStyle = c;
  for (;;) {
    g.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
// pixel string art: rows of chars, '.' or ' ' = transparent
function art(g, rows, pal, ox = 0, oy = 0) {
  for (let y = 0; y < rows.length; y++) {
    const r = rows[y];
    for (let x = 0; x < r.length; x++) {
      const ch = r[x];
      if (ch === '.' || ch === ' ') continue;
      const c = pal[ch];
      if (c) px(g, ox + x, oy + y, c);
    }
  }
}
// outline pass: transparent pixels next to opaque ones become a darkened mix of the neighbours
function outline(c, strength = 0.72, tint = '#0c1124') {
  const w = c.width, h = c.height, g = c.getContext('2d');
  const id = g.getImageData(0, 0, w, h), d = id.data, t = rgb(tint), set = [];
  const N = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (d[i + 3]) continue;
    let n = 0, r = 0, gg = 0, b = 0;
    for (const [dx, dy] of N) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const j = (yy * w + xx) * 4;
      if (d[j + 3] > 200) { n++; r += d[j]; gg += d[j + 1]; b += d[j + 2]; }
    }
    if (n) set.push([i, r / n, gg / n, b / n]);
  }
  for (const [i, r, gg, b] of set) {
    d[i] = r * (1 - strength) + t[0] * strength; d[i + 1] = gg * (1 - strength) + t[1] * strength;
    d[i + 2] = b * (1 - strength) + t[2] * strength; d[i + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  return c;
}
// copy canvas with transform
function xform(src, mode) {
  const w = src.width, h = src.height;
  const [c, g] = newCanvas(mode === 'cw' || mode === 'ccw' ? h : w, mode === 'cw' || mode === 'ccw' ? w : h);
  g.save();
  if (mode === 'flipv') { g.translate(0, h); g.scale(1, -1); }
  else if (mode === 'fliph') { g.translate(w, 0); g.scale(-1, 1); }
  else if (mode === 'cw') { g.translate(h, 0); g.rotate(Math.PI / 2); }
  else if (mode === 'ccw') { g.translate(0, w); g.rotate(-Math.PI / 2); }
  g.drawImage(src, 0, 0);
  g.restore();
  return c;
}

// ---------------------------------------------------------------- theme palettes
// each role: [hi, mid, lo, dark]
const PAL = {
  ice: {
    earth: ['#8ea3c8', '#7388b2', '#5a6f9b', '#43567e'], cap: ['#ffffff', '#eaf6fd', '#bcdcf0', '#8cb4d6'],
    stone: ['#b4c2da', '#93a4c4', '#7084ac', '#4d5c84'], ice: ['#f0feff', '#bdf0fc', '#82d3f2', '#4aa4da'],
    brick: ['#e39a78', '#c27458', '#98503f', '#64302d'], wood: ['#dca96c', '#bc864e', '#946038', '#603c24'],
    metal: ['#eef4fa', '#bcc8d8', '#8794ac', '#525e78'], crys: ['#f0ffff', '#a6f2ff', '#52c8f0', '#2a86c8'],
    leaf: ['#8fcfa4', '#4f9a78', '#357560', '#214c46'], wall: ['#3d4f78', '#364770', '#2e3d62', '#26335a'],
    glow: '#bff6ff', flame: ['#f4ffff', '#a8f0ff', '#4cc0f0', '#2a78d0'],
    lava: ['#fff2a0', '#ffc83c', '#ff8a1e', '#d4421a', '#8a1e1e'], spk: ['#f4ffff', '#bdeaff', '#74bff0', '#3a78c0'],
    belt: ['#3a4a6c', '#4c5f88', '#9fefff'],
  },
  forest: {
    earth: ['#96653c', '#7d5030', '#643e26', '#482b1b'], cap: ['#9fea62', '#68c852', '#44a043', '#2a7236'],
    stone: ['#b0b5a8', '#8d9488', '#6c746a', '#4a5248'], ice: ['#eafff6', '#b2f2dc', '#78d6bd', '#3fa496'],
    brick: ['#dca066', '#bb7e46', '#925c34', '#603b22'], wood: ['#d8a468', '#b9814a', '#8f5f36', '#5e3c22'],
    metal: ['#e6edf5', '#b4c0d0', '#808ea6', '#4c5872'], crys: ['#ffe6f6', '#ff9ee0', '#d44fb6', '#8a2a80'],
    leaf: ['#9be86f', '#63c34c', '#3f9a3f', '#265f31'], wall: ['#34503a', '#2d4833', '#26402c', '#1f3524'],
    glow: '#ffe58a', flame: ['#fff6c0', '#ffd24a', '#ff8a2a', '#d83a1a'],
    lava: ['#f6ff8a', '#b6f04a', '#5cc83a', '#2f9a3a', '#14603a'], spk: ['#eef2f6', '#b8c2cc', '#7f8a98', '#4a5260'],
    belt: ['#5a4030', '#74533c', '#ffe27a'],
  },
  cave: {
    earth: ['#6a5c9a', '#554886', '#43386d', '#2f2652'], cap: ['#a894e0', '#7f6cc0', '#5f4da0', '#3d3170'],
    stone: ['#7d8ab4', '#626f98', '#4b567c', '#343c5c'], ice: ['#e0f2ff', '#9ccaf4', '#6c9ae0', '#4468b8'],
    brick: ['#b484b0', '#8f5f8c', '#6c426c', '#482a4a'], wood: ['#a88aa0', '#86677f', '#654a60', '#422f44'],
    metal: ['#dce2f2', '#a6aed0', '#7480a8', '#464e74'], crys: ['#f6e6ff', '#cf92ff', '#8f52e8', '#512da0'],
    leaf: ['#7ff0d0', '#35b09a', '#25806e', '#17504e'], wall: ['#2b2750', '#26224a', '#201d40', '#191636'],
    glow: '#7ff7e6', flame: ['#f0fff4', '#8affc8', '#2ed6a0', '#15906c'],
    lava: ['#ffd0ff', '#ff7ae8', '#c63ad0', '#7e1fa8', '#3e1070'], spk: ['#f2eaff', '#c8b8f4', '#8c78c8', '#524288'],
    belt: ['#3a3466', '#4c4484', '#7ff7e6'],
  },
  volcano: {
    earth: ['#5e464c', '#4a353b', '#382629', '#251a1d'], cap: ['#9a8a8c', '#75676a', '#564a4e', '#3a3036'],
    stone: ['#9a7468', '#78564c', '#5a403a', '#3a2826'], ice: ['#e4ecf8', '#a9bcd8', '#7e94b8', '#566c92'],
    brick: ['#e67a4e', '#c4553a', '#963e30', '#62261f'], wood: ['#8a6a5a', '#6e5244', '#523c34', '#382624'],
    metal: ['#a8a0ac', '#7a7482', '#58525e', '#38333f'], crys: ['#ffe9a0', '#ff9a3c', '#e0501e', '#8f2214'],
    leaf: ['#7a6862', '#4c403e', '#352b2d', '#1f181b'], wall: ['#3a2524', '#33201f', '#2c1b1b', '#241616'],
    glow: '#ff8a2a', flame: ['#fff6c0', '#ffd24a', '#ff8a2a', '#d83a1a'],
    lava: ['#fff6a0', '#ffd23c', '#ff8a1e', '#e0401a', '#8a1818'], spk: ['#b8b0b8', '#7a7482', '#4c4652', '#2c2832'],
    belt: ['#2c2a32', '#403c48', '#ff9a2a'],
  },
};
const THEME_IDS = Object.keys(PAL);
const pal = (th) => PAL[th] || PAL.ice;
const ACC = { ice: '#7fd8ff', forest: '#ffd24a', cave: '#7ff7e6', volcano: '#ff8a2a' };


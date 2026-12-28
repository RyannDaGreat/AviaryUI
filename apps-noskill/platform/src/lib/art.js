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

// ---------------------------------------------------------------- solid tiles
function ballc(g, cx, cy, rx, ry, cols, opt = {}) {
  // like ball() but supports vertical clipping
  const maxY = opt.maxY ?? 1e9, minY = opt.minY ?? -1e9;
  const lx = opt.lx ?? -0.55, ly = opt.ly ?? -0.65;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    if (y >= maxY || y < minY) continue;
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      const d2 = dx * dx + dy * dy;
      if (d2 > 1) continue;
      const l = dx * lx + dy * ly;
      let c = cols[1];
      if (l < -0.5 && d2 < 0.85) c = cols[0];
      else if (l > 0.4 || (d2 > 0.9 && l > 0.05)) c = cols[2];
      px(g, x, y, c);
    }
  }
}

const CAP_PROFILE = {
  ice: [5, 5, 6, 6, 5, 5, 4, 5, 6, 6, 5, 4, 5, 5, 6, 5],
  forest: [5, 6, 5, 7, 5, 5, 6, 7, 5, 6, 5, 5, 7, 6, 5, 5],
  cave: [5, 5, 6, 5, 5, 5, 6, 6, 5, 5, 5, 6, 5, 5, 6, 5],
  volcano: [5, 5, 6, 6, 5, 5, 5, 6, 5, 6, 6, 5, 5, 5, 6, 5],
};

function bodyColor(P, th, kind, x, y) {
  const n = hash(x, y, kind === 'ground' ? 1 : kind === 'stone' ? 2 : 3);
  if (kind === 'ground') {
    const E = P.earth;
    let c = n < 0.1 ? E[2] : n > 0.93 ? E[0] : E[1];
    if (th === 'cave') {
      if ((y + ((x >> 2) & 1) * 2) % 8 === 5) c = E[2];
      if ((y + ((x >> 2) & 1) * 2) % 8 === 4 && n > 0.5) c = E[0];
      if (hash(x, y, 9) > 0.975) c = P.glow;
    } else if (th === 'forest') {
      for (const [bx, by] of [[3, 8], [11, 6], [7, 12], [13, 12]]) if ((x === bx || x === bx + 1) && (y === by || y === by + 1)) c = (x === bx && y === by) ? E[0] : E[2];
      if (hash(x, y, 4) > 0.985) c = '#5fc252';
    } else if (th === 'ice') {
      if (hash(x, y, 8) > 0.95) c = '#dcebfa';
      for (const [bx, by] of [[4, 9], [11, 12]]) if (x >= bx && x <= bx + 2 && y >= by && y <= by + 1) c = (y === by) ? E[0] : E[2];
    } else {
      const sp = [[3, 8], [4, 9], [5, 9], [10, 13], [11, 13], [11, 12], [13, 9], [8, 6]];
      for (const [bx, by] of sp) if (x === bx && y === by) c = (bx === 4 || bx === 11 || bx === 8) ? '#ff9a3a' : '#e8581e';
    }
    return c;
  }
  if (kind === 'stone') {
    const S = P.stone;
    const bx = x & 7, by = y & 7;
    let c = S[1];
    if (n < 0.14) c = S[2]; else if (n > 0.93) c = S[0];
    if (by === 0 || bx === 0) c = S[0];
    if (by === 7 || bx === 7) c = S[2];
    if ((bx === 7 && by === 7) || (bx === 0 && by === 7) || (bx === 7 && by === 0)) c = S[3];
    if (th === 'volcano' && bx === 3 && by === 3 && ((x >> 3) + (y >> 3)) % 2 === 0) c = '#ff7a2a';
    if (th === 'cave' && bx === 4 && by === 4 && ((x >> 3) + (y >> 3)) % 2 === 1) c = P.glow;
    if (th === 'forest' && by === 1 && bx > 1 && bx < 6 && n > 0.3) c = '#6aa05a';
    return c;
  }
  const I = P.ice;
  const d = (x + y) & 15;
  let c = I[1];
  if (n < 0.1) c = I[2];
  if (d === 3 || d === 4) c = I[0];
  if (d === 9 && n > 0.3) c = I[0];
  if (d === 10) c = I[2];
  if (d === 14 && n > 0.6) c = I[0];
  if (hash(x, y, 7) > 0.97) c = '#ffffff';
  return c;
}

function solidTile(g, P, th, kind, mask) {
  const up = mask & 1, rt = mask & 2, dn = mask & 4, lf = mask & 8;
  const B = kind === 'ground' ? P.earth : kind === 'stone' ? P.stone : P.ice;
  const edgeDk = B[3];
  const C = P.cap;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(g, x, y, bodyColor(P, th, kind, x, y));
  let capH = new Array(16).fill(0);
  let capOut = edgeDk;
  if (!up) {
    if (kind === 'ice') {
      capOut = P.ice[3];
      for (let x = 0; x < 16; x++) { px(g, x, 1, '#ffffff'); px(g, x, 2, lt(P.ice[0], 0.4)); capH[x] = 3; }
      for (let x = 0; x < 16; x++) if (hash(x, 0, 41) > 0.5) px(g, x, 2, '#ffffff');
    } else {
      capOut = C[3];
      for (let x = 0; x < 16; x++) {
        const dpt = kind === 'ground' ? CAP_PROFILE[th][x] : Math.max(3, CAP_PROFILE[th][x] - 3);
        capH[x] = dpt + 1;
        for (let y = 1; y < dpt; y++) {
          const n = hash(x, y, 21);
          let c;
          if (th === 'ice') { c = y === 1 ? C[0] : y < dpt - 1 ? C[1] : C[2]; if (y === 2 && n > 0.75) c = C[0]; }
          else if (th === 'forest') { c = y === 1 ? lt(C[0], 0.2 * (x % 2)) : y === 2 ? C[0] : y < dpt - 1 ? C[1] : C[2]; if (y > 2 && y < dpt - 1 && n > 0.82) c = C[2]; }
          else if (th === 'cave') { c = y === 1 ? C[0] : y < dpt - 1 ? C[1] : C[2]; if (y > 1 && n > 0.93) c = P.glow; else if (y > 1 && n < 0.05) c = '#ff8ae0'; }
          else { c = y === 1 ? C[0] : y < dpt - 1 ? C[1] : C[2]; if (y > 1 && n > 0.84) c = C[2]; if (y > 1 && n < 0.05) c = '#ff7a2a'; }
          px(g, x, y, c);
        }
        px(g, x, dpt, th === 'forest' && hash(x, 3, 30) > 0.5 ? C[2] : th === 'ice' ? '#6d89b4' : (th === 'volcano' && hash(x, 5, 31) > 0.7) ? '#e8581e' : C[3]);
      }
      if (th === 'ice') for (const x of [2, 7, 12]) px(g, x, 1, '#ffffff');
    }
    for (let x = 0; x < 16; x++) px(g, x, 0, capOut);
  }
  const sideCol = (x, hiX, hiC) => {
    for (let y = 0; y < 16; y++) {
      const incap = y < capH[x === 0 ? 0 : 15];
      px(g, x, y, incap ? capOut : edgeDk);
      if (!incap && hiC && kind !== 'stone') px(g, hiX, y, hiC);
    }
  };
  if (!lf) sideCol(0, 1, kind === 'ground' ? B[0] : lt(B[0], 0.2));
  if (!rt) sideCol(15, 14, B[2]);
  if (!dn) for (let x = 0; x < 16; x++) { px(g, x, 15, edgeDk); if (kind !== 'stone') px(g, x, 14, B[2]); }
  const cut = (x, y) => g.clearRect(x, y, 1, 1);
  if (!up && !lf) { cut(0, 0); px(g, 1, 0, capOut); px(g, 0, 1, capOut); }
  if (!up && !rt) { cut(15, 0); px(g, 14, 0, capOut); px(g, 15, 1, capOut); }
  if (!dn && !lf) { cut(0, 15); px(g, 1, 15, edgeDk); px(g, 0, 14, edgeDk); }
  if (!dn && !rt) { cut(15, 15); px(g, 14, 15, edgeDk); px(g, 15, 14, edgeDk); }
}

// ---------------------------------------------------------------- lava
function lavaTile(g, P, th, mask, frame) {
  const up = mask & 1;
  const L = P.lava;
  const s = frame / 4, TAU = Math.PI * 2;
  const surf = (x) => 2 + Math.round(1.1 * Math.sin(TAU * (x / 16 * 2 + s)) + 0.6 * Math.sin(TAU * (x / 16 * 3 - s * 2)));
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let top = 0;
    if (!up) { top = surf(x); if (y < top) continue; }
    const u0 = x / 16, v0 = y / 16;
    const u = u0 + 0.07 * Math.sin(TAU * (v0 * 2 - s)), v = v0 + 0.07 * Math.sin(TAU * (u0 * 3 + s));
    const f = 0.9 * Math.sin(TAU * (u * 1 + v * 1 + s)) + 0.8 * Math.sin(TAU * (u * 2 - v * 1 - s)) + 0.7 * Math.cos(TAU * (u * 1 - v * 3 + s * 1)) + (hash(x, y, 5) - 0.5) * 0.5;
    let c;
    if (f > 1.55) c = L[0]; else if (f > 0.75) c = L[1]; else if (f > -0.7) c = L[2]; else if (f > -1.55) c = L[3]; else c = L[4];
    if (!up) {
      if (y === top) c = L[0];
      else if (y === top + 1) c = f > 0.3 ? L[0] : L[1];
      else if (y === top + 2) c = f > 0.7 ? L[1] : L[2];
    }
    px(g, x, y, c);
  }
  if (!up) {
    [[4, 0], [11, 2]].forEach(([bx, off]) => {
      const ph = (frame + off) & 3, sy = surf(bx);
      if (ph === 1) px(g, bx, sy - 1, L[1]);
      else if (ph === 2) { rect(g, bx - 1, sy - 1, 3, 1, L[1]); px(g, bx, sy - 2, L[0]); }
      else if (ph === 3) { px(g, bx - 1, sy - 2, L[0]); px(g, bx + 1, sy - 2, L[0]); px(g, bx, sy - 1, L[2]); }
    });
  }
}

// ---------------------------------------------------------------- ladder
function ladderTile(g, P, th, mask) {
  const up = mask & 1;
  const y0 = up ? 0 : 1;
  const RX = [2, 11];
  if (th === 'ice') {
    const W = P.wood;
    for (const rx of RX) { rect(g, rx, y0, 3, 16 - y0, W[1]); rect(g, rx, y0, 1, 16 - y0, W[0]); rect(g, rx + 2, y0, 1, 16 - y0, W[2]); }
    for (const ry of [3, 11]) { rect(g, 5, ry, 6, 3, W[1]); rect(g, 5, ry, 6, 1, W[0]); rect(g, 5, ry + 2, 6, 1, W[2]); px(g, 3, ry + 1, '#aab4c8'); px(g, 12, ry + 1, '#aab4c8'); }
    for (const [x, y] of [[2, y0], [3, y0], [11, y0], [12, y0], [13, y0], [7, 2], [8, 2], [6, 10], [9, 10]]) px(g, x, y, '#ffffff');
    if (!up) { px(g, 2, 0, W[3]); px(g, 4, 0, W[3]); px(g, 11, 0, W[3]); px(g, 13, 0, W[3]); px(g, 3, 0, W[0]); px(g, 12, 0, W[0]); }
  } else if (th === 'forest') {
    const V = P.leaf;
    for (let y = y0; y < 16; y++) {
      const o = Math.round(Math.sin(y / 16 * Math.PI * 2) * 1.2), o2 = Math.round(Math.sin(y / 16 * Math.PI * 2 + 2.5) * 1.2);
      px(g, 2 + o, y, V[0]); px(g, 3 + o, y, V[1]); px(g, 4 + o, y, V[2]);
      px(g, 11 + o2, y, V[0]); px(g, 12 + o2, y, V[1]); px(g, 13 + o2, y, V[2]);
    }
    for (const ry of [3, 11]) for (let x = 5; x < 11; x++) { const k = x % 4 < 2; px(g, x, ry + (k ? 0 : 1), V[1]); px(g, x, ry + (k ? 1 : 2), V[3]); px(g, x, ry + (k ? 0 : 1) - 0, k ? V[0] : V[1]); }
    for (const [x, y] of [[0, 6], [1, 6], [15, 14], [14, 14], [1, 13], [14, 7], [0, 2], [15, 9]]) { if (y >= y0) px(g, x, y, V[1]); if (y >= y0 && x < 2) px(g, x + 1, y + 1 < 16 ? y + 1 : y, V[0]); }
    for (const [x, y] of [[1, 5], [14, 6], [2, 13]]) px(g, x, y, '#e8f8a0');
  } else if (th === 'cave') {
    const W = P.wood;
    for (const rx of RX) for (let y = y0; y < 16; y++) {
      const c = (y >> 1) & 1 ? '#d8c090' : '#a88c60';
      px(g, rx + 1, y, c); px(g, rx, y, (y >> 1) & 1 ? '#f0dcb0' : '#c8aa78'); px(g, rx + 2, y, '#6a5238');
    }
    for (const ry of [3, 11]) { rect(g, 4, ry, 8, 2, W[1]); rect(g, 4, ry, 8, 1, W[0]); rect(g, 4, ry + 2, 8, 1, W[3]); px(g, 3, ry, '#6a5238'); px(g, 3, ry + 1, '#6a5238'); px(g, 12, ry, '#6a5238'); px(g, 12, ry + 1, '#6a5238'); }
    if (!up) { for (const rx of RX) { px(g, rx - 1, 1, '#6a5238'); px(g, rx + 3, 1, '#6a5238'); px(g, rx, 0, '#d8c090'); px(g, rx + 1, 0, '#a88c60'); px(g, rx + 2, 0, '#6a5238'); } }
  } else {
    const M = P.metal;
    for (const rx of RX) { rect(g, rx, y0, 3, 16 - y0, M[1]); rect(g, rx, y0, 1, 16 - y0, M[0]); rect(g, rx + 2, y0, 1, 16 - y0, M[2]); }
    for (const ry of [3, 11]) { rect(g, 5, ry, 6, 3, M[1]); rect(g, 5, ry, 6, 1, M[0]); rect(g, 5, ry + 2, 6, 1, M[3]); px(g, 3, ry + 1, '#ff9a3a'); px(g, 12, ry + 1, '#ff9a3a'); }
    if (!up) { rect(g, 1, 0, 5, 2, M[0]); rect(g, 10, 0, 5, 2, M[0]); px(g, 2, 1, M[2]); px(g, 13, 1, M[2]); }
  }
  // dark outline columns on rails for contrast (not on topmost row)
  const o = P[th === 'ice' ? 'wood' : th === 'forest' ? 'leaf' : th === 'cave' ? 'wood' : 'metal'][3];
  void o;
}

// ---------------------------------------------------------------- spikes
function spikeUpCanvas(P, th) {
  const [c, g] = newCanvas(16, 16);
  const S = P.spk, M = P.metal;
  // base plate
  rect(g, 0, 13, 16, 3, M[2]); rect(g, 0, 13, 16, 1, M[0]); rect(g, 0, 15, 16, 1, M[3]);
  for (const x of [1, 6, 9, 14]) px(g, x, 14, M[3]);
  for (let k = 0; k < 3; k++) {
    const cx = 8 / 3 + k * 16 / 3;
    for (let y = 2; y < 13; y++) {
      const d = y - 2;
      const hw = 0.5 + d * 0.245;
      for (let x = Math.floor(cx - 3.2); x <= Math.ceil(cx + 3.2); x++) {
        if (x < 0 || x > 15) continue;
        const dx = x + 0.5 - cx;
        if (Math.abs(dx) > hw) continue;
        let col = S[1];
        if (dx < -hw * 0.35) col = S[0]; else if (dx > hw * 0.35) col = S[2];
        if (dx > hw - 0.9 && d > 3) col = S[3];
        if (th === 'volcano' && d < 3) col = d === 0 ? '#ffd23c' : '#ff6a2a';
        px(g, x, y, col);
      }
    }
  }
  outline(c, 0.5);
  return c;
}

// ---------------------------------------------------------------- blocks
function blockBase(g, B, rivets, borderCol) {
  const dkc = borderCol || B[3];
  rect(g, 0, 0, 16, 16, B[1]);
  rect(g, 1, 1, 14, 1, B[0]); rect(g, 1, 1, 1, 14, B[0]);
  rect(g, 2, 14, 13, 1, B[2]); rect(g, 14, 2, 1, 13, B[2]);
  g.fillStyle = dkc;
  g.fillRect(0, 0, 16, 1); g.fillRect(0, 15, 16, 1); g.fillRect(0, 0, 1, 16); g.fillRect(15, 0, 1, 16);
  if (rivets) for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) { px(g, x, y, B[3]); px(g, x - 0, y - 0, B[3]); px(g, x === 2 ? x : x, y, B[3]); }
  if (rivets) for (const [x, y] of [[3, 3], [12, 3], [3, 12], [12, 12]]) { px(g, x, y, B[0]); }
}

function brickTile(g, P) {
  const B = P.brick;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const row = y >> 2, off = (row & 1) * 4;
    const bi = (x + off) >> 3;
    const n = hash(bi, row, 77);
    let c = n < 0.3 ? B[1] : n < 0.65 ? mix(B[1], B[0], 0.25) : mix(B[1], B[2], 0.3);
    const ly = y & 3, lx = (x + off) & 7;
    if (ly === 3) c = B[3];
    else if (lx === 7) c = B[3];
    else if (ly === 0) c = B[0];
    else if (lx === 0) c = mix(B[0], B[1], 0.4);
    else if (ly === 2 && hash(x, y, 78) > 0.6) c = B[2];
    px(g, x, y, c);
  }
  for (let i = 0; i < 16; i++) { px(g, 0, i, B[3]); px(g, 15, i, B[3]); px(g, i, 15, B[3]); px(g, i, 0, B[0]); }
  px(g, 0, 0, B[3]);
}

function bonusTile(g, P, th, frame) {
  const G = ['#ffe48a', '#f6b83a', '#d47f1e', '#7a3f14'];
  blockBase(g, G, true);
  // coin emblem
  ell(g, 8, 8, 4, 5, '#8a4a14');
  ell(g, 8, 8, 3.2, 4.2, '#ffd74a');
  rect(g, 7, 5, 2, 6, '#fff4b0'); rect(g, 7, 6, 1, 4, '#c8861e');
  px(g, 6, 6, '#fff9d0'); px(g, 6, 7, '#fff4b0');
  // moving shine
  const k = [-6, 5, 13, 22][frame & 3];
  for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) {
    const d = x + y - k;
    if (d === 0 || d === 1) { const id = g.getImageData(x, y, 1, 1).data; px(g, x, y, toHex(id[0] + (255 - id[0]) * 0.6, id[1] + (255 - id[1]) * 0.6, id[2] + (255 - id[2]) * 0.6)); }
  }
}
function powerTile(g, P, th, frame) {
  const G = ['#b8a6ff', '#7f66e8', '#5238b8', '#251a6a'];
  blockBase(g, G, true);
  // diamond gem with sparkle
  poly(g, [[8, 3], [12, 8], [8, 13], [4, 8]], '#3a2a98');
  poly(g, [[8, 4], [11, 8], [8, 12], [5, 8]], '#58e4e0');
  poly(g, [[8, 4], [8, 12], [5, 8]], '#a8fff4');
  poly(g, [[8, 8], [11, 8], [8, 12]], '#2aa8c8');
  px(g, 7, 6, '#ffffff');
  const sp = [[11, 3], [4, 11], [12, 12], [3, 4]][frame & 3];
  px(g, sp[0], sp[1], '#ffffff'); px(g, sp[0] - 1, sp[1], '#d8d0ff'); px(g, sp[0] + 1, sp[1], '#d8d0ff'); px(g, sp[0], sp[1] - 1, '#d8d0ff'); px(g, sp[0], sp[1] + 1, '#d8d0ff');
}
function usedTile(g, P) {
  const U = ['#a39aa4', '#877e8a', '#6a6270', '#403a48'];
  blockBase(g, U, true);
  rect(g, 4, 4, 8, 8, U[2]); rect(g, 4, 4, 8, 1, U[3]); rect(g, 4, 4, 1, 8, U[3]); rect(g, 5, 11, 7, 1, U[0]); rect(g, 11, 5, 1, 7, U[0]);
  for (let y = 5; y < 11; y++) for (let x = 5; x < 11; x++) if (hash(x, y, 5) > 0.7) px(g, x, y, mix(U[2], U[3], 0.5));
}
function crumbleTile(g, P, th) {
  const S0 = P.stone;
  const base = [mix(S0[0], '#f0d8a0', 0.55), mix(S0[1], '#d8b878', 0.6), mix(S0[2], '#a88858', 0.6), mix(S0[3], '#5a4430', 0.6)];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const n = hash(x, y, 91);
    px(g, x, y, n < 0.15 ? base[2] : n > 0.9 ? base[0] : base[1]);
  }
  rect(g, 1, 1, 14, 1, base[0]); rect(g, 1, 1, 1, 14, base[0]);
  rect(g, 2, 14, 13, 1, base[2]); rect(g, 14, 2, 1, 13, base[2]);
  for (let i = 0; i < 16; i++) { const c = i % 4 === 3 ? base[1] : base[3]; px(g, i, 0, c); px(g, i, 15, c); px(g, 0, i, c); px(g, 15, i, c); }
  const cr = base[3];
  line(g, 4, 0, 5, 4, cr); line(g, 5, 4, 3, 8, cr); line(g, 3, 8, 6, 11, cr); line(g, 6, 11, 5, 15, cr);
  line(g, 5, 4, 9, 6, cr); line(g, 11, 15, 10, 11, cr); line(g, 10, 11, 13, 8, cr); line(g, 13, 8, 12, 4, cr);
  px(g, 9, 7, base[3]); px(g, 7, 12, base[3]);
  for (const [x, y] of [[4, 5], [6, 4], [4, 9], [7, 11], [11, 11], [12, 9]]) px(g, x, y, base[0]);
  g.clearRect(15, 0, 1, 1); g.clearRect(0, 15, 1, 1); px(g, 14, 0, cr); px(g, 15, 1, cr); px(g, 1, 15, cr); px(g, 0, 14, cr);
}
function onewayTile(g, P, th) {
  const W = P.wood;
  if (th === 'volcano') { // iron grate
    const M = P.metal;
    rect(g, 0, 0, 16, 5, M[1]); rect(g, 0, 0, 16, 1, M[0]); rect(g, 0, 3, 16, 1, M[2]); rect(g, 0, 4, 16, 1, M[3]);
    for (const x of [3, 7, 11, 15]) { rect(g, x - 1, 1, 1, 2, M[3]); px(g, x, 1, '#ff7a2a'); px(g, x, 2, '#c8401a'); }
    px(g, 0, 1, M[3]); px(g, 0, 2, M[3]);
  } else if (th === 'cave') { // crystal slab
    const S = P.stone;
    rect(g, 0, 0, 16, 5, S[1]); rect(g, 0, 0, 16, 1, S[0]); rect(g, 0, 3, 16, 1, S[2]); rect(g, 0, 4, 16, 1, S[3]);
    for (let x = 0; x < 16; x++) if (hash(x, 0, 12) > 0.6) px(g, x, 1, S[0]);
    for (const x of [3, 12]) { px(g, x, 1, P.glow); px(g, x, 2, '#35b09a'); }
    px(g, 7, 0, P.glow);
  } else {
    rect(g, 0, 0, 16, 5, W[1]); rect(g, 0, 0, 16, 1, W[0]); rect(g, 0, 3, 16, 1, W[2]); rect(g, 0, 4, 16, 1, W[3]);
    for (let x = 0; x < 16; x++) if (hash(x, 1, 13) > 0.7) px(g, x, 2, W[2]);
    px(g, 0, 1, W[3]); px(g, 0, 2, W[3]); px(g, 8, 1, W[3]); px(g, 8, 2, W[3]);
    for (const x of [3, 12]) { px(g, x, 2, W[3]); px(g, x, 1, W[0]); }
    if (th === 'ice') { rect(g, 0, 0, 16, 1, '#ffffff'); for (let x = 0; x < 16; x++) { if ((x * 5 + 3) % 7 < 4) px(g, x, 1, '#e4f2fc'); } px(g, 5, 2, '#bcdcf0'); px(g, 11, 2, '#bcdcf0'); }
    else { for (const x of [2, 3, 9, 13]) px(g, x, 0, '#68c852'); for (const x of [3, 9, 13]) px(g, x, 1, '#44a043'); px(g, 13, 2, '#2a7236'); }
  }
}
function convTile(g, P, th, dir, frame) {
  const [bd, bl, ch] = P.belt, M = P.metal;
  rect(g, 0, 0, 16, 16, M[2]);
  // belt strip
  rect(g, 0, 0, 16, 6, bd); rect(g, 0, 0, 16, 1, bl); rect(g, 0, 5, 16, 1, dk(bd, 0.4));
  const off = (((frame & 3) * 2 * dir) % 8 + 8) % 8;
  for (let k = -1; k < 3; k++) {
    const x0 = off + 8 * k;
    const cells = dir > 0 ? [[0, 1], [1, 1], [1, 2], [2, 2], [1, 3], [2, 3], [0, 4], [1, 4]] : [[2, 1], [1, 1], [1, 2], [0, 2], [1, 3], [0, 3], [2, 4], [1, 4]];
    for (const [cx, cy] of cells) { const xx = x0 + cx + 1; if (xx >= 0 && xx < 16) px(g, xx, cy, ch); }
  }
  // housing
  rect(g, 0, 6, 16, 10, M[2]); rect(g, 0, 6, 16, 1, M[3]); rect(g, 0, 7, 16, 1, M[1]);
  rect(g, 0, 14, 16, 1, M[3]); rect(g, 0, 15, 16, 1, dk(M[3], 0.4));
  for (let x = 0; x < 16; x++) if (hash(x, 9, 3) > 0.8) px(g, x, 10, M[1]);
  for (const gx of [4, 12]) {
    ell(g, gx, 10.5, 3.4, 3.4, M[3]); ell(g, gx, 10.5, 2.6, 2.6, M[1]); ell(g, gx, 10.5, 1.2, 1.2, M[3]);
    const a = (frame & 3) * Math.PI / 2 * dir;
    for (let i = 0; i < 4; i++) { const an = a + i * Math.PI / 2; px(g, Math.round(gx - 0.5 + Math.cos(an) * 2.2), Math.round(10 + Math.sin(an) * 2.2), i === 0 ? ch : M[0]); }
  }
  rect(g, 0, 6, 1, 9, M[3]); rect(g, 15, 6, 1, 9, M[3]); rect(g, 0, 0, 1, 6, dk(bd, 0.5)); rect(g, 15, 0, 1, 6, dk(bd, 0.5));
}

// ---------------------------------------------------------------- decor
function clumpLeaf(g, L, cx, cy, rx, ry, opt) { ballc(g, cx, cy, rx, ry, [L[0], L[1], L[2]], opt); }

function tuft(g, P, th) {
  if (th === 'ice') {
    line(g, 6, 13, 4, 7, '#a89868'); line(g, 8, 13, 9, 6, '#b8a878'); line(g, 10, 13, 12, 8, '#8a7a50'); line(g, 7, 13, 7, 9, '#9a8a5c');
    ballc(g, 8, 14.5, 6, 3.4, [P.cap[0], P.cap[1], P.cap[2]]);
    ballc(g, 3.5, 15, 3, 2, [P.cap[0], P.cap[1], P.cap[2]]);
    ballc(g, 12.5, 15, 3, 2, [P.cap[0], P.cap[1], P.cap[2]]);
  } else if (th === 'forest') {
    const L = P.leaf;
    const bl = [[3, 8, 1], [5, 5, 0], [7, 7, 2], [8, 4, 0], [10, 7, 1], [12, 6, 0], [13, 9, 2]];
    for (const [tx, ty, k] of bl) line(g, tx > 8 ? tx - 1 - (tx - 8) * 0.3 : tx + 1, 15, tx, ty, L[k]);
    for (const [tx, ty] of bl) px(g, tx, ty, L[0]);
    rect(g, 3, 14, 10, 2, L[2]); rect(g, 4, 13, 8, 1, L[1]);
    px(g, 5, 14, L[1]); px(g, 9, 14, L[1]);
  } else if (th === 'cave') {
    const L = P.leaf;
    ballc(g, 8, 15, 7, 2.6, [L[1], L[2], L[3]]);
    for (const [x, ty, r] of [[4, 10, 1.8], [8, 7, 2.2], [12, 11, 1.7]]) {
      line(g, x, 15, x, ty + 1, L[2]);
      ballc(g, x, ty, r, r, [L[0], L[1], L[2]]);
      px(g, x - 1, ty - 1, '#ffffff'); px(g, x, ty - (r > 2 ? 1 : 0), P.glow);
    }
  } else {
    ballc(g, 5, 14, 4, 2.6, [P.stone[1], P.stone[2], P.stone[3]]);
    ballc(g, 11, 14.5, 4, 2.4, [P.stone[1], P.stone[2], P.stone[3]]);
    for (const [x, y] of [[4, 13], [5, 14], [10, 14], [12, 13]]) px(g, x, y, '#ff9a3a');
    for (const [fx, fy, h] of [[5, 12, 5], [11, 12, 4], [8, 13, 3]]) {
      poly(g, [[fx, fy - h], [fx + 2, fy], [fx - 2, fy]], '#e8581e');
      poly(g, [[fx, fy - h + 2], [fx + 1, fy], [fx - 1, fy]], '#ffd23c');
    }
  }
}
function flower(g, P, th) {
  if (th === 'ice') { // frost flower
    const st = '#9ad0d8';
    line(g, 8, 15, 8, 8, st); line(g, 8, 13, 5, 11, st); line(g, 8, 12, 11, 10, st);
    px(g, 4, 10, '#d6f4ff'); px(g, 12, 9, '#d6f4ff');
    const cx = 8, cy = 6;
    for (const [dx, dy] of [[0, -3], [0, 3], [-3, 0], [3, 0], [-2, -2], [2, -2], [-2, 2], [2, 2]]) { px(g, cx + dx, cy + dy, '#e8fbff'); }
    for (const [dx, dy] of [[0, -2], [0, 2], [-2, 0], [2, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) px(g, cx + dx, cy + dy, '#aee8ff');
    px(g, cx, cy, '#ffffff'); px(g, cx, cy - 1, '#ffffff'); px(g, cx - 1, cy, '#7fd0f0');
  } else if (th === 'forest') {
    const L = P.leaf;
    line(g, 5, 15, 5, 9, L[2]); line(g, 11, 15, 11, 6, L[2]);
    poly(g, [[5, 13], [2, 11], [4, 12.5]], L[1]); poly(g, [[11, 14], [14, 12], [12, 13.5]], L[1]);
    const fl = (cx, cy, c1, c2) => { for (const [dx, dy] of [[0, -2], [0, 2], [-2, 0], [2, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) px(g, cx + dx, cy + dy, c1); px(g, cx, cy, c2); px(g, cx - 1, cy, c1); px(g, cx + 1, cy, c1); px(g, cx, cy - 1, c1); px(g, cx, cy + 1, c1); };
    fl(5, 7, '#ff7ab6', '#ffe45a'); fl(11, 4, '#ffffff', '#ffb02a');
    px(g, 4, 6, '#ffc0dc'); px(g, 10, 3, '#fff0f0');
  } else if (th === 'cave') {
    const L = P.leaf;
    line(g, 8, 15, 8, 5, L[2]); line(g, 8, 5, 11, 4, L[2]);
    line(g, 4, 15, 4, 10, L[2]); line(g, 12, 15, 12, 11, L[2]);
    ballc(g, 11, 6, 2.6, 3, ['#c8fff2', '#5fe8cc', '#25a898']);
    rect(g, 9, 8, 5, 1, '#25a898'); px(g, 10, 5, '#ffffff'); px(g, 11, 9, '#ffffff'); px(g, 12, 10, P.glow);
    ballc(g, 4, 9, 1.8, 2, ['#ffd0ff', '#ff7ae8', '#c63ad0']);
    ballc(g, 12, 10, 1.5, 1.8, ['#c8fff2', '#5fe8cc', '#25a898']);
    px(g, 8, 4, P.glow); px(g, 3, 6, P.glow);
  } else { // ember bloom
    line(g, 8, 15, 8, 8, '#4c403e'); line(g, 8, 13, 5, 11, '#4c403e'); line(g, 8, 12, 11, 10, '#4c403e');
    for (const a of [-1, 0, 1]) poly(g, [[8, 8], [8 + a * 3.2 - 1, 3 - (a === 0 ? 2 : 0)], [8 + a * 2.4 + 1.3, 8]], a === 0 ? '#e8581e' : '#c4402a');
    poly(g, [[8, 8], [7, 3], [9, 3]], '#ff9a3a'); poly(g, [[8, 8], [7.6, 5], [8.6, 5]], '#ffe27a');
    px(g, 5, 11, '#ff9a3a'); px(g, 11, 10, '#ff9a3a'); px(g, 6, 2, '#ffd23c'); px(g, 11, 4, '#ffd23c');
  }
}
function bush(g, P, th) {
  const L = P.leaf;
  const cl = [[5, 11, 5, 4], [11, 11, 5, 4], [8, 8, 5.5, 5]];
  for (const [x, y, rx, ry] of cl) clumpLeaf(g, L, x, y, rx, ry);
  rect(g, 2, 13, 12, 3, L[2]); rect(g, 3, 14, 10, 2, L[3]);
  if (th === 'ice') {
    for (const [x, y, rx, ry] of [[8, 5.2, 4.6, 2.6], [4.2, 9, 3, 1.8], [12, 9, 3, 1.8]]) ballc(g, x, y, rx, ry, [P.cap[0], P.cap[1], P.cap[2]]);
    px(g, 5, 12, '#ffffff'); px(g, 10, 13, '#ffffff'); px(g, 7, 11, '#ff6a6a');
  } else if (th === 'forest') {
    for (const [x, y] of [[5, 9], [10, 8], [8, 12], [12, 11], [4, 13]]) { px(g, x, y, '#ff4a5a'); px(g, x - 1, y - 1, '#ffb0b8'); }
    for (const [x, y] of [[6, 5], [9, 6], [3, 10]]) px(g, x, y, L[0]);
  } else if (th === 'cave') {
    for (const [x, y] of [[5, 9], [9, 6], [11, 11], [4, 12], [8, 11]]) { px(g, x, y, P.glow); px(g, x, y + 1, '#25a898'); }
    px(g, 7, 4, P.glow);
  } else {
    line(g, 3, 14, 6, 6, '#2c2427'); line(g, 8, 14, 8, 3, '#2c2427'); line(g, 13, 14, 11, 5, '#2c2427'); line(g, 6, 9, 3, 6, '#2c2427'); line(g, 10, 8, 13, 5, '#2c2427');
    for (const [x, y] of [[6, 6], [8, 3], [11, 5], [3, 6], [13, 5], [7, 11], [11, 12]]) px(g, x, y, '#ff7a2a');
    px(g, 8, 4, '#ffd23c');
  }
}
function trunk(g, P, th) {
  const W = P.wood;
  const cols = th === 'cave' ? ['#b99ac8', '#8a68a8', '#5f4580', '#392a56'] : th === 'volcano' ? ['#6a5a56', '#4a3e3e', '#33292c', '#1a1518'] : W;
  const L = 4, R = 11;
  for (let y = 0; y < 16; y++) {
    px(g, L, y, cols[3]); px(g, R, y, cols[3]);
    for (let x = L + 1; x < R; x++) {
      let c = cols[1];
      if (x === L + 1) c = cols[0]; else if (x >= R - 2) c = cols[2];
      const n = hash(x, y, 14);
      if (x > L + 1 && x < R - 2 && n > 0.85) c = cols[2];
      if (x === 7 && (y % 6) < 3 && n > 0.2) c = cols[2];
      px(g, x, y, c);
    }
  }
  // knot
  px(g, 8, 6, cols[3]); px(g, 9, 6, cols[3]); px(g, 8, 7, cols[2]); px(g, 9, 5, cols[0]);
  if (th === 'cave') { for (const [x, y] of [[6, 2], [6, 3], [9, 10], [9, 11], [7, 13]]) px(g, x, y, '#7ff7e6'); }
  if (th === 'volcano') { for (const [x, y] of [[6, 3], [6, 4], [9, 11], [7, 14], [9, 9]]) px(g, x, y, '#ff7a2a'); }
  if (th === 'ice') { for (const [x, y] of [[5, 1], [5, 2], [6, 2], [5, 9], [5, 10]]) px(g, x, y, '#ffffff'); px(g, 10, 13, '#dcebfa'); px(g, 10, 12, '#ffffff'); }
  if (th === 'forest') { px(g, 5, 4, '#68c852'); px(g, 6, 4, '#44a043'); px(g, 5, 5, '#68c852'); px(g, 10, 12, '#44a043'); px(g, 9, 12, '#68c852'); }
}
function canopy(g, P, th) {
  const L = P.leaf;
  rect(g, 0, 0, 16, 16, L[2]);
  if (th === 'ice') {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const z = y + Math.abs((x & 7) - 3.5);
      const k = Math.floor(z) & 7;
      let c = k === 0 ? '#ffffff' : k === 1 ? '#d4ecf6' : k === 2 ? L[0] : k < 5 ? L[1] : k < 7 ? L[2] : L[3];
      if (k === 0 && hash(x, y, 4) > 0.7) c = '#d4ecf6';
      px(g, x, y, c);
    }
  } else {
    const spots = [[3, 3, 4.2], [11, 2, 4], [8, 9, 4.6], [2, 12, 4], [14, 13, 4], [13, 7, 3]];
    for (const [x, y, r] of spots) clumpLeaf(g, L, x, y, r, r * 0.9);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const n = hash(x, y, 33);
      if (th === 'cave' && n > 0.965) px(g, x, y, P.glow);
      else if (th === 'volcano' && n > 0.96) px(g, x, y, '#ff7a2a');
      else if (th === 'forest' && n > 0.97) px(g, x, y, '#c8ff90');
    }
    if (th === 'cave') for (const [x, y] of [[4, 5], [10, 12], [13, 4]]) { px(g, x, y, '#ffffff'); px(g, x, y + 1, '#35b09a'); }
  }
  // ragged edge: clear a few edge pixels
  for (let i = 0; i < 16; i++) {
    for (const [x, y, s] of [[i, 0, 1], [i, 15, 2], [0, i, 3], [15, i, 4]]) if (hash(x, y, 60 + s) > 0.82) g.clearRect(x, y, 1, 1);
  }
}
function crystalTile(g, P, th, frame) {
  const C = P.crys;
  const pulse = [0, 0.18, 0.32, 0.18][frame & 3];
  const cc = C.map((c) => lt(c, pulse));
  const one = (cx, baseY, w, h, tilt) => {
    const tip = [cx + tilt, baseY - h];
    const sh = baseY - h * 0.72;
    const pts = [tip, [cx + w / 2, sh], [cx + w / 2, baseY], [cx - w / 2, baseY], [cx - w / 2, sh]];
    poly(g, pts, cc[1]);
    poly(g, [tip, [cx - w / 2, sh], [cx - w / 2, baseY], [cx + tilt * 0.5, baseY]], cc[0]);
    poly(g, [tip, [cx + w / 2, sh], [cx + w / 2, baseY], [cx + tilt * 0.5 + 1, baseY]], cc[2]);
    line(g, tip[0], tip[1] + 1, cx + tilt * 0.4, baseY - 1, cc[3] === cc[2] ? cc[1] : mix(cc[1], cc[3], 0.2));
  };
  one(3.5, 16, 3, 7, -2); one(12.5, 16, 3, 9, 2); one(8, 16, 5, 15, 0); one(6, 16, 3, 6, -1);
  const sp = [[8, 2], [12, 6], [5, 8], [10, 12]][frame & 3];
  px(g, sp[0], sp[1], '#ffffff'); px(g, sp[0] - 1, sp[1], cc[0]); px(g, sp[0] + 1, sp[1], cc[0]); px(g, sp[0], sp[1] - 1, cc[0]); px(g, sp[0], sp[1] + 1, cc[0]);
}
function icicle(g, P, th) {
  if (th === 'ice') {
    const I = P.ice;
    rect(g, 0, 0, 16, 2, '#ffffff'); rect(g, 0, 2, 16, 1, I[0]);
    for (const [cx, h] of [[2, 8], [6, 12], [10, 6], [13, 10]]) {
      for (let y = 2; y <= h; y++) {
        const hw = Math.max(0.5, 2 - y * 0.2 * (h > 9 ? 0.7 : 1) * 0.95);
        for (let x = cx - 2; x <= cx + 2; x++) { const dx = x + 0.5 - cx; if (Math.abs(dx) <= hw) px(g, x, y, dx < -hw + 0.8 ? I[0] : dx > hw - 0.8 ? I[2] : I[1]); }
      }
    }
    px(g, 6, 5, '#ffffff'); px(g, 6, 7, '#ffffff');
  } else if (th === 'forest') {
    const L = P.leaf;
    rect(g, 0, 0, 16, 2, L[2]); for (let x = 0; x < 16; x++) if (x % 3) px(g, x, 2, L[1]);
    for (const [x, h] of [[2, 9], [6, 13], [10, 7], [13, 11]]) {
      for (let y = 2; y < h; y++) px(g, x + (y % 6 < 3 ? 0 : 1), y, y % 4 < 2 ? L[1] : L[2]);
      px(g, x + 1, 5, L[0]); px(g, x - 1, 8, L[0]); px(g, x + 1, h - 3, L[0]);
      px(g, x, h, L[0]); px(g, x + (h % 6 < 3 ? 0 : 1), h - 1, L[1]);
    }
    px(g, 6, 11, '#ffe58a');
  } else if (th === 'cave') {
    const S = P.earth;
    rect(g, 0, 0, 16, 2, S[2]); rect(g, 0, 2, 16, 1, S[1]);
    for (const [cx, h] of [[3, 7], [8, 13], [13, 9]]) {
      for (let y = 2; y <= h; y++) {
        const hw = Math.max(0.5, 2.6 - (y - 2) * 0.25);
        for (let x = cx - 3; x <= cx + 3; x++) { const dx = x + 0.5 - cx; if (Math.abs(dx) <= hw) px(g, x, y, dx < -hw + 1 ? S[0] : dx > hw - 1 ? S[2] : S[1]); }
      }
      px(g, cx, h + 1, '#7ff7e6'); px(g, cx, h + 3, '#bffaf0');
    }
  } else {
    const S = P.stone;
    rect(g, 0, 0, 16, 2, S[2]); rect(g, 0, 2, 16, 1, S[1]);
    for (const [cx, h] of [[3, 8], [8, 12], [13, 7]]) {
      for (let y = 2; y <= h; y++) {
        const hw = Math.max(0.5, 2.6 - (y - 2) * 0.25);
        for (let x = cx - 3; x <= cx + 3; x++) { const dx = x + 0.5 - cx; if (Math.abs(dx) <= hw) px(g, x, y, dx < -hw + 1 ? S[0] : dx > hw - 1 ? S[2] : S[1]); }
      }
      px(g, cx, h, '#ff9a3a'); px(g, cx, h - 1, '#e8581e'); px(g, cx, h + 1, '#ffd23c');
    }
  }
}
function pillarTile(g, P, th, mask) {
  const up = mask & 1, dn = mask & 4;
  const Q = th === 'ice' ? P.ice : th === 'volcano' ? ['#6a5a66', '#4a3c4c', '#32283a', '#1a1420'] : th === 'cave' ? P.crys.map((c, i) => mix(c, P.stone[i], 0.4)) : P.stone;
  for (let y = 0; y < 16; y++) {
    px(g, 4, y, Q[3]); px(g, 11, y, Q[3]);
    for (let x = 5; x < 11; x++) px(g, x, y, x === 5 ? Q[0] : x === 6 ? lt(Q[1], 0.1) : x < 9 ? Q[1] : Q[2]);
    px(g, 8, y, Q[2]);
    if (hash(7, y, 4) > 0.9) px(g, 7, y, Q[2]);
  }
  if (th === 'volcano') for (const y of [3, 9, 13]) { px(g, 7, y, '#ff7a2a'); px(g, 7, y + 1, '#e8581e'); }
  if (th === 'forest') for (const [x, y] of [[5, 5], [6, 5], [5, 6], [9, 10], [10, 10], [10, 11]]) px(g, x, y, '#5fc252');
  const slab = (y0, y1, isTop) => {
    rect(g, 2, y0, 12, y1 - y0 + 1, Q[1]);
    rect(g, 2, y0, 12, 1, isTop ? Q[3] : Q[0]); rect(g, 2, y1, 12, 1, isTop ? Q[0] : Q[3]);
    rect(g, 2, y0, 1, y1 - y0 + 1, Q[3]); rect(g, 13, y0, 1, y1 - y0 + 1, Q[3]);
    rect(g, 3, isTop ? y0 + 1 : y1 - 1, 10, 1, isTop ? Q[0] : Q[2]);
    rect(g, 10, y0 + 1, 3, y1 - y0 - 1, Q[2]);
    rect(g, 3, isTop ? y1 - 1 : y0 + 1, 7, 1, isTop ? Q[2] : Q[0]);
  };
  if (!up) { slab(0, 3, true); rect(g, 4, 3, 8, 1, Q[3]); }
  if (!dn) { slab(12, 15, false); rect(g, 4, 12, 8, 1, Q[3]); }
}
function chainTile(g, P, th, mask) {
  const up = mask & 1, dn = mask & 4;
  const M = th === 'ice' ? ['#e8f6ff', '#a8c4dc', '#6c88a8', '#34486a'] : th === 'forest' ? ['#d8c090', '#a8885a', '#7a5e3a', '#46321e'] : th === 'cave' ? P.metal : ['#8a8490', '#5a5462', '#3e3a46', '#1e1a24'];
  const y0 = up ? 0 : 4;
  for (let y = y0; y < 16; y++) {
    const p = (y - y0) & 7;
    if (p === 0 || p === 3) { px(g, 7, y, M[0]); px(g, 8, y, M[1]); }
    if (p === 1 || p === 2) { px(g, 6, y, M[0]); px(g, 9, y, M[2]); }
    if (p === 4 || p === 5 || p === 6 || p === 7) { if (p === 4 || p === 7) { px(g, 7, y, M[1]); px(g, 8, y, M[2]); } else { px(g, 7, y, M[0]); px(g, 8, y, M[1]); } }
    if (p === 1 || p === 2) { px(g, 5, y, M[3]); px(g, 10, y, M[3]); }
    if (p === 0 || p === 3) { px(g, 6, y, M[3]); px(g, 9, y, M[3]); }
  }
  if (!up) {
    rect(g, 4, 0, 8, 3, M[1]); rect(g, 4, 0, 8, 1, M[0]); rect(g, 4, 2, 8, 1, M[3]); rect(g, 4, 0, 1, 3, M[3]); rect(g, 11, 0, 1, 3, M[3]);
    px(g, 5, 1, M[3]); px(g, 10, 1, M[3]); rect(g, 6, 3, 4, 1, M[3]);
    px(g, 7, 3, M[2]); px(g, 8, 3, M[2]);
  }
  if (!dn) { /* tail: leave as is */ }
}
function torchTile(g, P, th, frame) {
  const F = P.flame;
  const M = th === 'ice' ? P.metal : th === 'forest' ? P.wood : th === 'cave' ? P.stone : P.metal;
  rect(g, 7, 9, 2, 7, M[1]); rect(g, 7, 9, 1, 7, M[0]); rect(g, 8, 9, 1, 7, M[2]);
  rect(g, 5, 8, 6, 2, M[2]); rect(g, 5, 8, 6, 1, M[0]); rect(g, 6, 10, 4, 1, M[3]);
  px(g, 5, 9, M[3]); px(g, 10, 9, M[3]);
  rect(g, 6, 11, 1, 1, M[3]);
  const sw = [0, 1, 0, -1][frame & 3], hgt = [5, 6, 5, 6][frame & 3];
  ballc(g, 8, 6, 3.2, 3.2, [F[2], F[2], F[3]]);
  poly(g, [[8 + sw, 8 - hgt - 1], [11, 6.5], [5, 6.5]], F[2]);
  poly(g, [[8 + sw * 0.6, 8 - hgt + 1], [10, 7], [6, 7]], F[1]);
  ballc(g, 8, 6.4, 1.8, 2.4, [F[0], F[0], F[1]]);
  const sp = [[10, 2], [6, 1], [9, 0], [5, 2]][frame & 3];
  px(g, sp[0], sp[1], F[0]);
}
function fenceTile(g, P, th) {
  const M = th === 'ice' || th === 'forest' ? P.wood : th === 'cave' ? ['#efe6d6', '#cfc4b0', '#9c9080', '#5c5240'] : P.metal;
  for (const py of [6, 11]) { rect(g, 0, py, 16, 2, M[1]); rect(g, 0, py, 16, 1, M[0]); rect(g, 0, py + 2, 16, 1, M[3]); }
  for (const x0 of [2, 10]) {
    rect(g, x0, 4, 4, 12, M[1]); rect(g, x0, 4, 1, 12, M[0]); rect(g, x0 + 3, 4, 1, 12, M[2]);
    rect(g, x0 - 1 + 1, 3, 2, 1, M[1]); px(g, x0 + 1, 2, M[0]); px(g, x0 + 2, 3, M[2]);
    rect(g, x0 - 1, 3, 1, 1, M[3]);
    px(g, x0 + 1, 8, M[3]); px(g, x0 + 2, 13, M[3]);
    rect(g, x0 + 3, 4, 1, 12, M[3]); rect(g, x0, 4, 1, 12, M[3]);
    rect(g, x0 + 1, 4, 1, 12, M[0]);
    px(g, x0 + 1, 3, M[0]); px(g, x0 + 2, 3, M[1]);
    px(g, x0 + 1, 2, M[1]); px(g, x0 + 1, 3, M[0]);
    if (th === 'ice') { rect(g, x0, 2, 4, 1, '#ffffff'); rect(g, x0 + 1, 1, 2, 1, '#ffffff'); }
    if (th === 'volcano') { px(g, x0 + 1, 2, '#ff7a2a'); px(g, x0 + 2, 3, '#ff7a2a'); }
  }
  if (th === 'forest') for (const [x, y] of [[0, 5], [6, 5], [13, 10]]) px(g, x, y, '#68c852');
  for (const [x, y] of [[0, 6], [0, 11]]) px(g, x, y, M[0]);
}
function cloudTile(g, P, th) {
  const C = th === 'ice' ? ['#ffffff', '#eaf6ff', '#bcd8f0'] : th === 'forest' ? ['#ffffff', '#f2f8ff', '#cfe0f0'] : th === 'cave' ? ['#bcc2f0', '#9aa0d8', '#7478b8'] : ['#9a8a8c', '#7c6e72', '#5c5058'];
  const b = (cx, cy, rx, ry) => ballc(g, cx, cy, rx, ry, C, { maxY: 14, lx: -0.3, ly: -0.8 });
  b(3.8, 11, 3.6, 3.2); b(8, 8, 4.6, 4.8); b(12.4, 11, 3.8, 3.2); b(8, 12, 7.5, 2.6);
  rect(g, 0, 13, 16, 0, C[2]);
  for (let x = 2; x < 15; x++) { const id = g.getImageData(x, 13, 1, 1).data; if (id[3]) px(g, x, 13, C[2]); }
  if (th === 'volcano') { px(g, 6, 11, '#ff7a2a'); px(g, 12, 9, '#ff9a3a'); }
}
function wallTile(g, P, th, mask) {
  const W = P.wall;
  const up = mask & 1, rt = mask & 2, dn = mask & 4, lf = mask & 8;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const n = hash(x, y, 71);
    let c = W[1];
    if (th === 'forest') { // vertical planks
      const bx = x & 3;
      c = bx === 0 ? W[2] : bx === 3 ? W[0] : W[1];
      if (n > 0.93) c = W[2]; if (bx === 1 && ((y + (x >> 2) * 5) % 9 === 0)) c = W[3];
    } else if (th === 'cave') {
      c = n < 0.18 ? W[2] : n > 0.9 ? W[0] : W[1];
      if ((x + y * 2) % 11 === 0 && n > 0.2) c = W[3];
    } else { // blocks / bricks
      const row = th === 'volcano' ? y >> 2 : y >> 3, h = th === 'volcano' ? 3 : 7;
      const off = th === 'volcano' ? (row & 1) * 4 : 0;
      const lx = (x + off) & 7, ly = y & h;
      c = n < 0.12 ? W[2] : n > 0.92 ? W[0] : W[1];
      if (ly === h) c = W[3]; else if (lx === 7) c = W[2]; else if (ly === 0 || lx === 0) c = W[0];
    }
    px(g, x, y, c);
  }
  if (!up) { rect(g, 0, 0, 16, 1, W[3]); rect(g, 0, 1, 16, 1, W[0]); }
  if (!dn) rect(g, 0, 15, 16, 1, W[3]);
  if (!lf) rect(g, 0, 0, 1, 16, W[3]);
  if (!rt) rect(g, 15, 0, 1, 16, W[3]);
}
function mushroomTile(g, P, th) {
  const set = {
    ice: [['#c8e8ff', '#7fb8f0', '#4a80d0'], '#ffffff', ['#f4faff', '#d4e4f4', '#a8bcd4']],
    forest: [['#ffb070', '#ee7a3a', '#b84a22'], '#fff4d0', ['#fff4e0', '#e8d4b4', '#b89c7c']],
    cave: [['#c8fff4', '#4fe0d0', '#2a90a8'], '#ff8ae0', ['#e0fff8', '#a8e0d8', '#6ca8b0']],
    volcano: [['#ffb040', '#ee5a22', '#a82a1a'], '#ffe27a', ['#ffe0b0', '#d8a878', '#986c48']],
  }[th];
  const [capc, spot, stem] = set;
  const mush = (cx, cy, rx, ry, sx0, sw, sy0) => {
    rect(g, sx0, sy0, sw, 16 - sy0, stem[1]); rect(g, sx0, sy0, 1, 16 - sy0, stem[0]); rect(g, sx0 + sw - 1, sy0, 1, 16 - sy0, stem[2]);
    rect(g, sx0, sy0, sw, 1, stem[2]);
    ballc(g, cx, cy, rx, ry, capc, { maxY: cy + 0.8 });
    rect(g, cx - rx + 1, cy, rx * 2 - 1, 1, capc[2]);
    return [cx, cy, rx, ry];
  };
  mush(6, 8, 5.4, 4.4, 5, 3, 8);
  px(g, 4, 5, spot); px(g, 5, 5, spot); px(g, 8, 4, spot); px(g, 8, 6, spot); px(g, 7, 7, spot); px(g, 3, 7, spot);
  mush(12, 12, 3.2, 2.6, 11, 2, 12);
  px(g, 11, 10, spot); px(g, 13, 11, spot);
  if (th === 'cave' || th === 'volcano') px(g, 2, 3, th === 'cave' ? '#7ff7e6' : '#ffd23c');
}
function rockTile(g, P, th) {
  const S = P.stone;
  const cols = [S[0], S[1], S[2]];
  ballc(g, 8, 11, 7, 5.2, cols, { maxY: 16 });
  ballc(g, 12, 13, 4, 3, cols, { maxY: 16 }); ballc(g, 4, 13.5, 3.4, 2.6, cols, { maxY: 16 });
  rect(g, 1, 15, 14, 1, S[2]);
  line(g, 6, 8, 8, 11, S[3]); line(g, 8, 11, 7, 14, S[3]);
  px(g, 5, 9, S[0]); px(g, 11, 12, S[0]);
  if (th === 'ice') { ballc(g, 8, 7, 5, 2.4, [P.cap[0], P.cap[1], P.cap[2]], { maxY: 9 }); px(g, 4, 9, P.cap[1]); px(g, 12, 10, P.cap[1]); }
  else if (th === 'forest') { for (const [x, y] of [[4, 9], [5, 8], [6, 7], [7, 7], [8, 7], [9, 7], [10, 8], [5, 9], [6, 8], [11, 9], [12, 11]]) px(g, x, y, y % 2 ? P.cap[1] : P.cap[2]); px(g, 7, 7, P.cap[0]); px(g, 8, 7, P.cap[0]); }
  else if (th === 'cave') { poly(g, [[9, 3], [11, 8], [7, 8]], '#cf92ff'); poly(g, [[9, 3], [9, 8], [7, 8]], '#f6e6ff'); poly(g, [[4, 6], [5.5, 9], [2.5, 9]], '#8f52e8'); px(g, 9, 4, '#ffffff'); }
  else { line(g, 4, 11, 7, 13, '#ff7a2a'); line(g, 7, 13, 10, 12, '#ff9a3a'); line(g, 10, 12, 12, 14, '#e8581e'); px(g, 8, 8, '#ff7a2a'); px(g, 9, 9, '#e8581e'); }
}
function lampTile(g, P, th) {
  const M = th === 'volcano' ? P.metal : th === 'forest' ? P.wood : th === 'cave' ? P.stone : P.metal;
  const glow = th === 'ice' ? '#ffe9a0' : th === 'forest' ? '#e8ff8a' : th === 'cave' ? '#7ff7e6' : '#ff9a3a';
  const glow2 = th === 'ice' ? '#ffc84a' : th === 'forest' ? '#9ae04a' : th === 'cave' ? '#25b8a8' : '#e0501e';
  rect(g, 7, 6, 2, 10, M[1]); rect(g, 7, 6, 1, 10, M[0]); rect(g, 8, 6, 1, 10, M[2]);
  rect(g, 5, 15, 6, 1, M[2]); rect(g, 6, 14, 4, 1, M[1]); rect(g, 6, 13, 1, 1, M[0]);
  rect(g, 4, 5, 8, 1, M[3]); rect(g, 4, 6, 8, 1, M[2]);
  rect(g, 5, 1, 6, 5, glow); rect(g, 6, 2, 3, 3, '#fffbe8'); rect(g, 9, 2, 2, 4, glow2); rect(g, 5, 5, 6, 1, glow2);
  rect(g, 5, 1, 1, 5, M[3]); rect(g, 10, 1, 1, 5, M[3]);
  rect(g, 4, 0, 8, 1, M[2]); rect(g, 5, 0, 6, 1, M[0]); px(g, 4, 1, M[3]); px(g, 11, 1, M[3]);
  px(g, 7, 6, M[3]);
  if (th === 'ice') { rect(g, 4, 0, 8, 1, '#ffffff'); px(g, 5, 1, '#ffffff'); px(g, 10, 1, '#ffffff'); }
}

// ---------------------------------------------------------------- tile dispatch
const SOLID_KIND = { [T.GROUND]: 'ground', [T.STONE]: 'stone', [T.ICE]: 'ice' };
const OUTLINED = new Set([T.TUFT, T.FLOWER, T.BUSH, T.CRYSTAL, T.MUSHROOM, T.ROCK, T.LAMP, T.TORCH, T.CLOUD, T.SPIKE_U, T.SPIKE_D, T.SPIKE_L, T.SPIKE_R]);
const _tiles = new Map();
const _spikeCache = {};

function paintTile(th, id, mask, frame) {
  const [c, g] = newCanvas(TS, TS);
  const P = pal(th);
  if (SOLID_KIND[id]) solidTile(g, P, th, SOLID_KIND[id], mask);
  else switch (id) {
    case T.EMPTY: break;
    case T.BRICK: brickTile(g, P); break;
    case T.BONUS: bonusTile(g, P, th, frame); break;
    case T.POWER: powerTile(g, P, th, frame); break;
    case T.USED: usedTile(g, P); break;
    case T.ONEWAY: onewayTile(g, P, th); break;
    case T.CRUMBLE: crumbleTile(g, P, th); break;
    case T.CONV_R: convTile(g, P, th, 1, frame); break;
    case T.CONV_L: convTile(g, P, th, -1, frame); break;
    case T.SPIKE_U: case T.SPIKE_D: case T.SPIKE_L: case T.SPIKE_R: {
      const k = th;
      const up = _spikeCache[k] || (_spikeCache[k] = spikeUpCanvas(P, th));
      const mode = { [T.SPIKE_U]: null, [T.SPIKE_D]: 'flipv', [T.SPIKE_L]: 'ccw', [T.SPIKE_R]: 'cw' }[id];
      g.drawImage(mode ? xform(up, mode) : up, 0, 0);
      return c;
    }
    case T.LAVA: lavaTile(g, P, th, mask, frame); break;
    case T.LADDER: ladderTile(g, P, th, mask); break;
    case T.TUFT: tuft(g, P, th); break;
    case T.FLOWER: flower(g, P, th); break;
    case T.BUSH: bush(g, P, th); break;
    case T.TRUNK: trunk(g, P, th); break;
    case T.CANOPY: canopy(g, P, th); break;
    case T.CRYSTAL: crystalTile(g, P, th, frame); break;
    case T.ICICLE: icicle(g, P, th); break;
    case T.PILLAR: pillarTile(g, P, th, mask); break;
    case T.CHAIN: chainTile(g, P, th, mask); break;
    case T.TORCH: torchTile(g, P, th, frame); break;
    case T.FENCE: fenceTile(g, P, th); break;
    case T.CLOUD: cloudTile(g, P, th); break;
    case T.WALL: wallTile(g, P, th, mask); break;
    case T.MUSHROOM: mushroomTile(g, P, th); break;
    case T.ROCK: rockTile(g, P, th); break;
    case T.LAMP: lampTile(g, P, th); break;
    default: { // unknown tile: magenta checker
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(g, x, y, ((x >> 2) + (y >> 2)) & 1 ? '#ff00ff' : '#400040');
    }
  }
  if (OUTLINED.has(id)) outline(c, 0.7);
  return c;
}

export function getTile(themeId, tileId, mask = 15, frame = 0) {
  const th = PAL[themeId] ? themeId : 'ice';
  const def = TILE_DEFS[tileId];
  const m = def && def.auto ? (mask | 0) & 15 : 0;
  const f = def && def.anim ? ((frame | 0) % 4 + 4) % 4 : 0;
  const key = th + '|' + tileId + '|' + m + '|' + f;
  let c = _tiles.get(key);
  if (!c) { c = paintTile(th, tileId, m, f); _tiles.set(key, c); }
  return c;
}

//@@NEXT
// ---------------------------------------------------------------- hero (penguin)
const HN = ['#7088c8', '#4a5c9e', '#2c3a72'];
const HW = ['#ffffff', '#e9f1fb', '#b2c5e2'];
const HO = ['#ffd868', '#ff9a2a', '#d4601a'];
const HS = ['#8ff6f4', '#2bb4dc', '#1b78b4'];
const EYE_DK = '#0f1530';

function flipperShape(g, bx, by, ang, len, w0, w1, cols) {
  const a = (ang * Math.PI) / 180;
  const dx = -Math.sin(a), dy = Math.cos(a);
  const nx = -dy, ny = dx;
  const tx = bx + dx * len, ty = by + dy * len;
  poly(g, [[bx + nx * w0, by + ny * w0], [tx + nx * w1, ty + ny * w1], [tx - nx * w1, ty - ny * w1], [bx - nx * w0, by - ny * w0]], cols[0]);
  // light edge
  const lx0 = bx + nx * (w0 - 0.6), ly0 = by + ny * (w0 - 0.6);
  line(g, lx0, ly0, tx + nx * (w1 - 0.4), ty + ny * (w1 - 0.4), cols[1]);
}

function foot(g, x, y) {
  // 4 wide x 2 tall wedge pointing right, y = top row
  rect(g, x, y, 3, 1, HO[0]); rect(g, x, y + 1, 4, 1, HO[1]);
  px(g, x, y + 1, HO[2]); px(g, x + 3, y + 1, HO[0]);
}

function heroDraw(o = {}) {
  const [c, g] = newCanvas(16, 16);
  const rx = o.rx ?? 6, ry = o.ry ?? 6.4;
  const cx = o.cx ?? 7.5;
  const cy = o.cy ?? (14.4 - ry);
  const sh = o.shear || 0;
  const at = (ny) => cx + sh * ny * ry * 0.5;
  const FL = ['#2a3570', '#9db0ec'];
  if (o.fl2 !== undefined) flipperShape(g, o.fl2Bx ?? cx + 1.2, cy + 0.1 * ry, o.fl2, 5, 1.5, 0.7, ['#1f2858', '#5a6cb0']);
  // body
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const ny = (y + 0.5 - cy) / ry, sx = at(ny);
    const nx = (x + 0.5 - sx) / rx, d2 = nx * nx + ny * ny;
    if (d2 > 1) continue;
    const l = nx * -0.55 + ny * -0.65;
    let col = HN[1];
    if (l > 0.45 || (d2 > 0.93 && l > 0.05)) col = HN[2];
    else if (l < -0.5 && d2 < 0.85) col = HN[0];
    const bnx = (nx - 0.32) / 0.68, bny = (ny - 0.45) / 0.62;
    if (bnx * bnx + bny * bny <= 1 && !o.noBelly) col = bnx > 0.5 ? HW[2] : (bnx < -0.45 && bny < -0.1) ? HW[0] : HW[1];
    px(g, x, y, col);
  }
  const ey = Math.round(cy - 0.62 * ry) + (o.eyeDy || 0);
  const ex = Math.round(at(-0.62) + 0.42 * rx - 1.5);
  const sy = Math.round(cy + 0.15 * ry);
  // scarf
  const rowSpan = (y) => {
    const ny = (y + 0.5 - cy) / ry; const w = Math.sqrt(Math.max(0, 1 - ny * ny)) * rx; const s = at(ny);
    return [Math.round(s - w + 0.01), Math.round(s + w - 0.01)];
  };
  const [xl] = rowSpan(sy);
  const t = o.tail ?? 0;
  if (!o.noTail) {
    poly(g, [[xl + 2, sy], [xl - 2.5, sy + 0.5 + t], [xl - 3.5, sy + 2.5 + t], [xl - 3, sy + 3.5 + t], [xl + 1.5, sy + 2.5]], HS[1]);
    line(g, xl - 2, sy + 2 + t, xl + 1, sy + 1.5, HS[2]);
  }
  for (let r = 0; r < 2; r++) {
    const [a, b] = rowSpan(sy + r);
    for (let x = a; x <= b; x++) px(g, x, sy + r, r === 0 ? (((x >> 1) & 1) ? HS[0] : HS[1]) : (((x >> 1) & 1) ? HS[1] : HS[2]));
    px(g, b, sy + r, HS[2]);
  }
  const [, xr] = rowSpan(sy + 1);
  rect(g, xr - 3, sy + 2, 2, 2, HS[1]); px(g, xr - 3, sy + 3, HS[2]); px(g, xr - 2, sy + 3, HS[2]); px(g, xr - 3, sy + 2, HS[0]);
  // eye
  const mode = o.noFace ? 'none' : (o.eye || 'open');
  if (mode === 'open' || mode === 'up' || mode === 'wide') {
    const big = mode === 'wide';
    rect(g, ex, ey, 3, 4, '#ffffff');
    const py0 = mode === 'up' ? ey : ey + 1;
    rect(g, ex + 1, py0, 2, 3, EYE_DK);
    px(g, ex + 1, py0, '#ffffff');
    if (big) { px(g, ex, ey - 1, '#ffffff'); px(g, ex + 1, ey - 1, '#ffffff'); px(g, ex + 2, ey - 1, '#ffffff'); }
  } else if (mode === 'blink') {
    rect(g, ex, ey + 2, 3, 1, EYE_DK); px(g, ex + 2, ey + 1, EYE_DK);
  } else if (mode === 'hurt') {
    px(g, ex, ey, EYE_DK); px(g, ex + 1, ey + 1, EYE_DK); px(g, ex + 2, ey + 2, EYE_DK); px(g, ex + 1, ey + 3, EYE_DK); px(g, ex, ey + 4, EYE_DK);
    px(g, ex + 2, ey + 1, '#ffffff'); px(g, ex, ey + 2, '#ffffff'); px(g, ex, ey + 3, '#ffffff');
  } else if (mode === 'x') {
    rect(g, ex, ey, 3, 4, '#ffffff');
    px(g, ex, ey, EYE_DK); px(g, ex + 2, ey, EYE_DK); px(g, ex + 1, ey + 1, EYE_DK); px(g, ex, ey + 2, EYE_DK); px(g, ex + 2, ey + 2, EYE_DK); px(g, ex + 1, ey + 3, '#ffffff');
    px(g, ex + 1, ey + 2, EYE_DK);
  } else if (mode === 'happy') {
    px(g, ex, ey + 3, EYE_DK); px(g, ex + 1, ey + 2, EYE_DK); px(g, ex + 2, ey + 3, EYE_DK); px(g, ex + 1, ey + 1, '#ffffff');
    rect(g, ex, ey + 4 > 15 ? 15 : ey + 4, 1, 0, EYE_DK);
  }
  // beak
  const bx = ex + 3;
  if (!o.noFace) {
  const open = o.beakOpen;
  rect(g, bx, ey + 2, 3, 1, HO[0]); px(g, bx + 1, ey + 2, HO[1]); px(g, bx + 2, ey + 2, HO[1]);
  if (open) { rect(g, bx, ey + 3, 2, 1, '#7a2418'); rect(g, bx, ey + 4, 3, 1, HO[2]); px(g, bx + 2, ey + 4, HO[1]); }
  else { rect(g, bx, ey + 3, 2, 1, HO[1]); px(g, bx, ey + 3, HO[2]); px(g, bx + 1, ey + 3, HO[2]); }
  }
  // feet
  const feet = o.feet || [[3, 0], [8, 0]];
  for (const [fx, lift] of feet) foot(g, fx, 14 - lift + (o.dy || 0) * 0);
  // near flipper
  if (o.fl !== undefined) {
    flipperShape(g, o.flAbs ?? (at(0.0) - 1.2 + (o.flBx || 0)), cy + 0.12 * ry, o.fl, o.flLen ?? 5.2, 2.0, 0.9, FL);
  }
  if (o.sweat) { px(g, 2, 2, '#bfe9ff'); px(g, 2, 3, '#7fd0ff'); px(g, 1, 3, '#7fd0ff'); px(g, 3, 3, '#7fd0ff'); }
  if (!o.noOutline) outline(c, 0.72);
  return c;
}

function heroBack(frame) { // climbing, seen from behind
  const [c, g] = newCanvas(16, 16);
  const cx = 8, cy = 8.6, rx = 4.9, ry = 6;
  const up = frame & 1;
  const L = !up, R = up;
  flipperShape(g, 4.4, 8, L ? 152 : 20, 5.6, 1.9, 0.8, ['#3f509a', '#a8bbf2']);
  flipperShape(g, 11.6, 8, R ? -152 : -20, 5.6, 1.9, 0.8, ['#3f509a', '#a8bbf2']);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d2 = nx * nx + ny * ny;
    if (d2 > 1) continue;
    const l = nx * -0.5 + ny * -0.65;
    let col = HN[1];
    if (l > 0.5 || (d2 > 0.92 && l > 0)) col = HN[2]; else if (l < -0.4 && d2 < 0.8) col = HN[0];
    if (x === 8 && y > 4 && y < 13) col = mix(col, HN[2], 0.3);
    px(g, x, y, col);
  }
  // scarf
  for (let x = 4; x <= 11; x++) { px(g, x, 6, ((x >> 1) & 1) ? HS[0] : HS[1]); px(g, x, 7, ((x >> 1) & 1) ? HS[1] : HS[2]); }
  rect(g, 6, 8, 2, 3, HS[1]); px(g, 7, 10, HS[2]); px(g, 6, 8, HS[0]); rect(g, 8, 8, 1, 2, HS[2]);
  // head tuft
  px(g, 7, 2, HN[0]); px(g, 8, 2, HN[0]);
  // heels
  rect(g, 4, 14, 3, 2, HO[1]); rect(g, 9, 14, 3, 2, HO[1]);
  if (up) { rect(g, 4, 14, 3, 1, HO[0]); rect(g, 9, 13, 3, 1, HO[0]); rect(g, 9, 14, 3, 1, HO[1]); } else { rect(g, 9, 14, 3, 1, HO[0]); rect(g, 4, 13, 3, 1, HO[0]); }
  outline(c, 0.72);
  return c;
}

function heroSlide() {
  const [c, g] = newCanvas(16, 16);
  const cx = 8.2, cy = 11.6, rx = 6.9, ry = 3.7;
  rect(g, 0, 10, 2, 2, HO[1]); px(g, 0, 10, HO[0]); px(g, 1, 12, HO[2]);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d2 = nx * nx + ny * ny;
    if (d2 > 1) continue;
    let col = ny < -0.45 ? HN[0] : ny < 0.1 ? HN[1] : HN[2];
    if (ny >= 0.1 && nx > -0.8) col = ny > 0.62 ? HW[2] : HW[1];
    px(g, x, y, col);
  }
  // scarf at the neck + streaming tail
  for (let y = 8; y <= 14; y++) { const ny = (y + 0.5 - cy) / ry; if (Math.abs(ny) < 0.98) { px(g, 10, y, HS[0]); px(g, 11, y, HS[1]); } }
  poly(g, [[10, 8], [5, 5.8], [3, 6.4], [5.5, 7.6], [10, 9.4]], HS[1]); line(g, 4, 6.8, 9.5, 8.7, HS[2]); line(g, 5.5, 6.4, 9, 7.6, HS[0]);
  // flipper along the side
  flipperShape(g, 9, 11, 72, 5.6, 1.4, 0.6, ['#2a3570', '#9db0ec']);
  // eye + beak
  rect(g, 12, 9, 2, 3, '#ffffff'); rect(g, 13, 10, 1, 2, EYE_DK); px(g, 13, 10, '#ffffff'); px(g, 13, 11, EYE_DK);
  rect(g, 14, 12, 2, 1, HO[0]); rect(g, 14, 13, 2, 1, HO[1]);
  outline(c, 0.72);
  return c;
}

function heroWings(frame) {
  const [c, g] = newCanvas(16, 16);
  const sx = 6.5, sy = 8.2;
  const up = frame & 1;
  const feathers = up ? [[-78, 7.4], [-104, 7.8], [-130, 7.6], [-156, 6.6]] : [[102, 6.2], [126, 7], [150, 7.2], [172, 6.4]];
  feathers.forEach(([deg, len], i) => {
    const a = (deg * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
    const tx = sx + dx * len, ty = sy + dy * len;
    poly(g, [[sx + nx * 1.5, sy + ny * 1.5], [tx + nx * 1.4, ty + ny * 1.4], [tx - nx * 1.4, ty - ny * 1.4], [sx - nx * 1.5, sy - ny * 1.5]], i % 2 ? '#e8f0fc' : '#ffffff');
    line(g, sx + nx * 1.5, sy + ny * 1.5, tx + nx * 1.3, ty + ny * 1.3, '#a8c0e8');
    line(g, sx, sy, tx - dx * 0.5, ty - dy * 0.5, '#d4e2f8');
  });
  ell(g, sx, sy, 1.9, 1.9, '#ffffff'); px(g, sx - 1, sy - 1, '#d4e2f8');
  outline(c, 0.5, '#4a68a8');
  return c;
}

const HERO_FRAMES = {
  hero_idle: (f) => {
    const ry = [6.4, 6.8, 6.8, 6.4][f];
    return heroDraw({ ry, eye: f === 2 ? 'blink' : 'open', fl: [8, 12, 12, 8][f], tail: [0, 1, 1, 0][f], feet: [[3, 0], [8, 0]] });
  },
  hero_run: (f) => {
    const p = (f * Math.PI) / 3;
    const bob = (f % 3 === 1) ? 1 : 0;
    const f1 = Math.round(5 + 3 * Math.sin(p)), f2 = Math.round(5 - 3 * Math.sin(p));
    return heroDraw({
      ry: 6.2, cy: 8.2 - bob, shear: 0.9 * Math.cos(p), eye: 'open',
      fl: -38 * Math.sin(p) + 10, fl2: 38 * Math.sin(p) + 5, tail: [1, 0, -1, 1, 0, -1][f],
      feet: [[f1, Math.cos(p) > 0.4 ? 1 : 0], [f2, -Math.cos(p) > 0.4 ? 1 : 0]],
    });
  },
  hero_jump: () => heroDraw({ ry: 6.9, rx: 5.7, fl: 148, flAbs: 2.4, fl2: -148, fl2Bx: 12.6, eye: 'wide', feet: [[3, 1], [8, 1]], tail: -1, beakOpen: false }),
  hero_fall: () => heroDraw({ ry: 6.5, fl: 112, flAbs: 2.4, fl2: -112, fl2Bx: 12.6, flLen: 5.6, eye: 'up', feet: [[2, 0], [9, 1]], tail: -2, beakOpen: true, shear: -0.3 }),
  hero_duck: () => heroDraw({ ry: 4.5, rx: 6.9, fl: 28, eye: 'open', feet: [[2, 0], [9, 0]], tail: 0, eyeDy: -0 }),
  hero_slide: () => heroSlide(),
  hero_hurt: () => heroDraw({ ry: 6.2, rx: 6.3, fl: 100, flAbs: 2.4, fl2: -100, fl2Bx: 12.6, eye: 'hurt', beakOpen: true, feet: [[2, 0], [9, 0]], tail: 1, sweat: true, shear: -0.5 }),
  hero_climb: (f) => heroBack(f),
  hero_wall: () => heroDraw({ ry: 6.5, cx: 7.6, rx: 5.7, fl: -172, flAbs: 12.5, flLen: 6.4, eye: 'up', feet: [[7, 0], [9, 3]], tail: -1, shear: -0.2 }),
  hero_dead: () => heroDraw({ ry: 6.3, cy: 8.2, fl: 155, flAbs: 2.4, fl2: -155, fl2Bx: 12.6, eye: 'x', beakOpen: true, feet: [[3, 1], [8, 0]], tail: -2, shear: 0.6 }),
  hero_win: (f) => {
    const hop = [0, 2, 0, 2][f];
    return heroDraw({ ry: [5.8, 6.8, 5.8, 6.8][f], cy: (f % 2 ? 14.4 - 6.8 : 14.4 - 5.8) - hop, shear: [0.8, 0, -0.8, 0][f], fl: 148, flAbs: 2.4, fl2: -148, fl2Bx: 12.6, eye: 'happy', feet: [[3, hop ? 1 : 0], [8, hop ? 1 : 0]], tail: [1, -1, 1, -1][f] });
  },
  fx_wings: (f) => heroWings(f),
};
// ---------------------------------------------------------------- enemies
const RD = ['#ff9a6a', '#e8442e', '#a82424', '#6a1420'];

function crabDraw(f, squash) {
  const [c, g] = newCanvas(16, 16);
  if (squash) {
    ballc(g, 8, 13.4, 6.8, 2.7, [RD[0], RD[1], RD[2]]);
    ball(g, 2, 13, 2, 1.6, [RD[0], RD[1], RD[2]]); ball(g, 14, 13, 2, 1.6, [RD[0], RD[1], RD[2]]);
    px(g, 5, 12, '#ffffff'); px(g, 11, 12, '#ffffff');
    px(g, 6, 13, EYE_DK); px(g, 10, 13, EYE_DK); px(g, 5, 13, '#ffffff'); px(g, 11, 13, '#ffffff');
    for (const x of [3, 6, 9, 12]) px(g, x, 15, RD[3]);
    outline(c, 0.7);
    return c;
  }
  const lowClaw = f & 1;
  // legs
  const lg = f & 1 ? [3, 6, 9, 12] : [4, 7, 10, 13];
  for (const x of lg) { px(g, x, 14, RD[2]); px(g, x + (f & 1 ? -1 : 1), 15, RD[3]); }
  // arms + claws
  const cy = lowClaw ? 6.2 : 4.8;
  line(g, 3, 10, 2, cy + 2, RD[2]); line(g, 13, 10, 14, cy + 2, RD[2]);
  for (const [cx, dir] of [[2, -1], [14, 1]]) {
    ballc(g, cx, cy, 2.6, 2.3, [RD[0], RD[1], RD[2]]);
    // pincer notch
    px(g, cx + (dir > 0 ? 0 : 0), Math.round(cy) - 2, 0 ? '#000' : RD[3]);
    g.clearRect(cx, Math.round(cy) - 3, 1, 2);
    px(g, cx, Math.round(cy) - 1, RD[3]);
  }
  // eye stalks
  line(g, 6, 8, 5.5, 4, RD[2]); line(g, 10, 8, 10.5, 4, RD[2]);
  for (const ex of [5.5, 10.5]) { ball(g, ex, 3.6, 2, 2, ['#ffffff', '#f4f4ff', '#c8d0e8']); px(g, Math.round(ex) + 0, 3, EYE_DK); px(g, Math.round(ex), 4, EYE_DK); }
  // shell
  ballc(g, 8, 10.6, 6.2, 4.2, [RD[0], RD[1], RD[2]], { maxY: 15 });
  for (const [x, y] of [[5, 9], [8, 8], [11, 10], [7, 12], [10, 12]]) px(g, x, y, RD[0]);
  px(g, 6, 8, '#ffd0b0'); px(g, 5, 10, '#ffd0b0');
  rect(g, 3, 13, 10, 1, RD[2]);
  // mouth
  px(g, 8, 11, RD[3]); px(g, 9, 11, RD[3]);
  outline(c, 0.7);
  return c;
}

const UR = ['#b898f0', '#7a4cc8', '#47268c'];
const UT = ['#c8fff4', '#2ed6c0', '#168a8a'];
function urchinDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const cx = 8, cy = 8.4;
  const n = 12;
  const off = f * (Math.PI / n);
  for (let i = 0; i < n; i++) {
    const a = off + (i * Math.PI * 2) / n;
    const dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
    const R = 7.2 - (i % 2 ? 0.8 : 0);
    poly(g, [[cx + dx * R, cy + dy * R], [cx + dx * 3 + nx * 1.4, cy + dy * 3 + ny * 1.4], [cx + dx * 3 - nx * 1.4, cy + dy * 3 - ny * 1.4]], UT[1]);
    line(g, cx + dx * 4, cy + dy * 4, cx + dx * (R - 0.6), cy + dy * (R - 0.6), UT[0]);
  }
  ball(g, cx, cy, 4.6, 4.6, UR);
  // angry face
  for (const ex of [6, 9]) { rect(g, ex, 7, 2, 2, '#ffffff'); px(g, ex + 1, 8, EYE_DK); }
  px(g, 5, 6, EYE_DK); px(g, 6, 6, EYE_DK); px(g, 9, 6, EYE_DK); px(g, 10, 6, EYE_DK); px(g, 7, 7, EYE_DK); px(g, 8, 7, UR[2]);
  px(g, 6, 7, EYE_DK); px(g, 9, 7, EYE_DK);
  rect(g, 7, 11, 3, 1, EYE_DK); px(g, 7, 10, '#ffffff'); px(g, 9, 10, '#ffffff');
  outline(c, 0.7);
  return c;
}

const BT = ['#a98ac8', '#664a88', '#3a2858'];
function batDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const wingM = '#7a58a8', wingD = '#2e1e48', wingL = '#a888d4';
  const wing = (m) => {
    const X = (x) => (m ? 16 - x : x);
    let pts, bones;
    if (f & 1) { // down
      pts = [[5.5, 7.4], [0, 9.4], [0.4, 13.8], [2.4, 11.6], [3.4, 14.4], [5, 11.6], [6.4, 11]];
      bones = [[5, 8, 0.8, 11], [5, 8, 3, 13], [5.5, 8.5, 4.6, 12]];
    } else { // up
      pts = [[5.5, 8], [0.5, 2], [1.6, 6.5], [2.6, 4.6], [3.4, 8], [4.8, 6.8], [6, 10]];
      bones = [[5, 8, 1, 2.5], [5, 8.5, 2.5, 5.5], [5.5, 8.5, 3.6, 8]];
    }
    poly(g, pts.map(([x, y]) => [X(x), y]), wingM);
    for (const [x0, y0, x1, y1] of bones) line(g, X(x0), y0, X(x1), y1, wingD);
    const [tx, ty] = (f & 1) ? [1.5, 12.5] : [1.5, 3.5];
    px(g, X(Math.round(tx)), Math.round(ty), wingL);
  };
  wing(0); wing(1);
  // ears
  poly(g, [[5.2, 5.2], [6, 1.8], [7.6, 4.4]], BT[1]); poly(g, [[10.8, 5.2], [10, 1.8], [8.4, 4.4]], BT[1]);
  px(g, 6, 3, '#d8a0e0'); px(g, 10, 3, '#d8a0e0');
  ball(g, 8, 8.8, 3.8, 4.2, BT);
  // fur tufts
  px(g, 7, 12, BT[0]); px(g, 9, 12, BT[2]); px(g, 8, 13, BT[1]);
  // eyes
  for (const ex of [6, 9]) { rect(g, ex, 7, 2, 2, '#ffe45a'); px(g, ex + 1, 8, '#ff7a1a'); px(g, ex, 7, '#ffffff'); }
  px(g, 6, 6, wingD); px(g, 9, 6, wingD); px(g, 7, 6, BT[2]); px(g, 10, 6, BT[2]);
  px(g, 7, 10, '#ffffff'); px(g, 9, 10, '#ffffff'); rect(g, 8, 10, 1, 1, wingD);
  outline(c, 0.7);
  return c;
}

const FG = ['#b8ff8a', '#5cc83a', '#2f8a3a', '#1c5a2a'];
function hopperDraw(jump) {
  const [c, g] = newCanvas(16, 16);
  if (!jump) {
    // hind legs
    ballc(g, 3.8, 12.8, 3.2, 2.8, [FG[1], FG[2], FG[3]]);
    ballc(g, 12.2, 12.8, 3.2, 2.8, [FG[1], FG[2], FG[3]]);
    ballc(g, 8, 11, 6, 4.2, [FG[0], FG[1], FG[2]], { maxY: 16 });
    rect(g, 4, 14, 9, 2, FG[2]);
    for (const [x, y] of [[5, 9], [9, 8], [11, 10]]) { px(g, x, y, FG[2]); px(g, x + 1, y, FG[2]); }
    // belly highlight / mouth
    line(g, 6, 12, 13, 12, FG[3]); px(g, 13, 11, FG[3]);
    // eyes
    for (const ex of [5.5, 11]) { ball(g, ex, 7.2, 2.4, 2.4, ['#ffffff', '#f2fff0', '#b8d8b0']); rect(g, Math.round(ex), 7, 2, 2, EYE_DK); px(g, Math.round(ex), 7, '#ffffff'); }
    // toes
    for (const x of [1, 3, 5, 10, 12, 14]) px(g, x, 15, FG[1]);
  } else {
    // stretched
    // hind legs extended down-left
    poly(g, [[4, 10], [6.5, 11], [3.5, 15.5], [1, 15.5]], FG[2]);
    line(g, 1, 15, 3, 15, FG[1]); px(g, 4, 15, FG[1]);
    // front leg
    poly(g, [[10, 10], [11, 11.4], [14.5, 13], [14.5, 11.5]], FG[2]); px(g, 15, 12, FG[1]);
    ballc(g, 8, 8.4, 4.6, 6, [FG[0], FG[1], FG[2]]);
    for (const ex of [5.5, 10.6]) { ball(g, ex, 3.4, 2.2, 2.2, ['#ffffff', '#f2fff0', '#b8d8b0']); rect(g, Math.round(ex), 3, 2, 2, EYE_DK); px(g, Math.round(ex), 3, '#ffffff'); }
    rect(g, 8, 8, 4, 1, FG[3]); px(g, 11, 9, '#ff7a8a');
    px(g, 6, 11, FG[2]); px(g, 9, 12, FG[2]);
  }
  outline(c, 0.7);
  return c;
}

function cannonDraw() {
  const [c, g] = newCanvas(16, 16);
  const I = ['#aab6cc', '#6a7690', '#3a4560', '#1c2236'];
  // wheel + carriage
  poly(g, [[1.5, 15.5], [3, 9], [12, 9], [13, 15.5]], '#8a6040'); // carriage
  line(g, 3, 10, 12, 10, '#b88858'); line(g, 2, 15, 13, 15, '#5a3a24');
  ball(g, 5.5, 12.6, 3, 3, ['#7a86a0', '#4a5470', '#2a3248']); px(g, 5, 12, '#c8d2e8'); px(g, 6, 13, '#10162a');
  // barrel
  rect(g, 3, 3, 10, 6, I[1]); rect(g, 3, 3, 10, 2, I[0]); rect(g, 3, 8, 10, 1, I[2]); rect(g, 3, 5, 10, 1, mix(I[0], I[1], 0.5));
  rect(g, 4, 3, 1, 6, I[2]); rect(g, 9, 3, 1, 6, I[2]);
  // breech
  ball(g, 2.8, 6, 2.4, 3.2, [I[0], I[1], I[2]]);
  // muzzle
  rect(g, 12, 2, 3, 8, I[0]); rect(g, 12, 2, 3, 1, '#d8e2f2'); rect(g, 14, 2, 1, 8, I[1]); rect(g, 12, 9, 3, 1, I[2]);
  rect(g, 13, 4, 2, 4, I[3]); px(g, 14, 5, '#000');
  // snow
  rect(g, 5, 2, 5, 1, '#ffffff'); rect(g, 6, 1, 3, 1, '#ffffff'); px(g, 10, 2, '#d4ecf6'); px(g, 4, 3, '#ffffff'); px(g, 7, 3, '#d4ecf6');
  rect(g, 6, 9, 3, 1, '#ffffff');
  outline(c, 0.7);
  return c;
}
function ballDraw(kind) {
  const [c, g] = newCanvas(8, 8);
  if (kind === 'cannonball') { ball(g, 4, 4, 3.1, 3.1, ['#9aa6bc', '#4a5468', '#1e2438']); px(g, 3, 2, '#e8f0ff'); px(g, 2, 3, '#c8d2e8'); }
  else { ball(g, 4, 4, 3.1, 3.1, ['#ffffff', '#e4f2ff', '#a8c4e4']); px(g, 3, 2, '#ffffff'); px(g, 5, 5, '#8fb0d8'); px(g, 5, 2, '#c8e0f4'); }
  outline(c, kind === 'snowball' ? 0.55 : 0.7);
  return c;
}

function droneDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const M = ['#dbe6f4', '#93a2bc', '#5a6682', '#343c58'];
  // tail fin
  poly(g, [[3.5, 9], [0.5, 6.5], [1.5, 11]], M[2]);
  // skids
  line(g, 4, 13.5, 12, 13.5, M[3]); line(g, 5, 12, 4.5, 14, M[3]); line(g, 11, 12, 11.5, 14, M[3]);
  // dome
  ballc(g, 8, 9.6, 6, 4.2, [M[0], M[1], M[2]], { maxY: 13 });
  rect(g, 3, 12, 10, 1, M[3]);
  // eye
  ball(g, 10.4, 9.4, 2.6, 2.6, ['#ffb0b0', '#ff3a3a', '#a01020']); px(g, 9, 8, '#ffffff'); px(g, 11, 10, '#ff8080');
  g.fillStyle = M[3]; px(g, 10, 6, M[3]); px(g, 11, 6, M[3]); px(g, 12, 7, M[3]);
  // mast + rotor
  rect(g, 7, 4, 2, 2, M[2]); px(g, 7, 4, M[0]);
  if (f & 1) { rect(g, 3, 2, 10, 1, '#f0f6ff'); rect(g, 4, 3, 8, 1, M[1]); }
  else { rect(g, 1, 3, 14, 1, '#f0f6ff'); rect(g, 2, 2, 3, 1, M[1]); rect(g, 11, 2, 3, 1, M[1]); }
  // antenna
  line(g, 5, 6, 4, 3.5, M[3]); px(g, 4, 3, '#ff5a5a');
  outline(c, 0.7);
  return c;
}

const IC = ['#f4fdff', '#bdeeff', '#7fd0f0', '#4aa0d8', '#2a6aa8'];
function slammerDraw(angry) {
  const [c, g] = newCanvas(32, 32);
  const spike = (pts, col) => poly(g, pts, col);
  // spikes
  for (let i = 0; i < 4; i++) {
    const p = 7 + i * 6;
    spike([[p - 3, 27.5], [p, 31.6], [p + 3, 27.5]], IC[2]); spike([[p - 3, 27.5], [p, 31.6], [p, 27.5]], IC[1]);
    spike([[p - 3, 4.5], [p, 0.6], [p + 3, 4.5]], IC[2]); spike([[p - 3, 4.5], [p, 0.6], [p, 4.5]], IC[1]);
    spike([[4.5, p - 3], [0.6, p], [4.5, p + 3]], IC[2]); spike([[4.5, p - 3], [0.6, p], [4.5, p]], IC[1]);
    spike([[27.5, p - 3], [31.6, p], [27.5, p + 3]], IC[3]); spike([[27.5, p - 3], [31.6, p], [27.5, p]], IC[2]);
  }
  // block
  rect(g, 4, 4, 24, 24, IC[1]);
  for (let y = 4; y < 28; y++) for (let x = 4; x < 28; x++) {
    const d = (x + y) & 15; const n = hash(x, y, 3);
    let col = IC[1];
    if (d === 4 || d === 5) col = IC[0]; else if (d === 11 && n > 0.4) col = IC[2]; else if (n < 0.07) col = IC[2]; else if (n > 0.95) col = IC[0];
    px(g, x, y, col);
  }
  rect(g, 4, 4, 24, 2, IC[0]); rect(g, 4, 4, 2, 24, IC[0]);
  rect(g, 4, 26, 24, 2, IC[3]); rect(g, 26, 4, 2, 24, IC[3]);
  rect(g, 6, 24, 20, 2, IC[2]); rect(g, 24, 6, 2, 20, IC[2]);
  px(g, 4, 4, IC[0]); px(g, 27, 27, IC[4]);
  for (const [x, y] of [[6, 6], [25, 6], [6, 25], [25, 25]]) { px(g, x, y, IC[4]); }
  // cracks
  line(g, 20, 6, 22, 10, IC[2]); line(g, 8, 24, 11, 21, IC[2]);
  // face
  const eyeY = 12;
  if (!angry) {
    for (const ex of [8, 18]) {
      rect(g, ex, eyeY, 6, 5, '#ffffff'); rect(g, ex, eyeY + 4, 6, 1, '#cfe4f6');
      rect(g, ex + 2, eyeY + 1, 3, 3, '#2a5aa8'); px(g, ex + 2, eyeY + 1, '#ffffff'); rect(g, ex + 3, eyeY + 2, 2, 2, '#0e2a5a');
      rect(g, ex, eyeY - 1, 6, 2, IC[3]); // lid
      rect(g, ex, eyeY, 6, 1, IC[2]);
    }
    rect(g, 12, 21, 8, 1, IC[4]); px(g, 11, 20, IC[4]); px(g, 20, 20, IC[4]);
  } else {
    for (const [ex, flip] of [[7, 0], [19, 1]]) {
      rect(g, ex, eyeY, 6, 5, '#ff4a3a'); rect(g, ex + 1, eyeY + 1, 4, 3, '#ffd23c'); rect(g, ex + 2, eyeY + 1, 2, 3, '#fff6c0');
      rect(g, ex + (flip ? 2 : 3), eyeY + 2, 1, 2, '#400808');
      // slanted brow
      for (let i = 0; i < 7; i++) { const yy = eyeY - 2 + (flip ? Math.floor(i * 0.5) : Math.floor((6 - i) * 0.5)); rect(g, ex - 1 + i, yy, 1, 2, '#1c2a5a'); }
    }
    rect(g, 11, 20, 10, 5, '#2a1030');
    for (let i = 0; i < 5; i++) { poly(g, [[11 + i * 2, 20], [12 + i * 2, 22.6], [13 + i * 2, 20]], '#ffffff'); }
    for (let i = 0; i < 4; i++) { poly(g, [[12 + i * 2, 25], [13 + i * 2, 22.6], [14 + i * 2, 25]], '#ffffff'); }
    // red glow flecks
    px(g, 5, 11, '#ff8a7a'); px(g, 26, 11, '#ff8a7a');
  }
  outline(c, 0.65);
  return c;
}

const WB = ['#c89870', '#97694a', '#6a4430', '#432a1e'];
const WG = ['#fff4b0', '#ffc83c', '#c8861e'];
function walrusDraw(o = {}) {
  const [c, g] = newCanvas(32, 32);
  const dy = o.dy || 0, hx = o.hx || 0, hy = o.hy || 0;
  // back flipper / tail
  poly(g, [[3, 24 + dy], [0.5, 29 + dy], [7, 28 + dy], [8, 24 + dy]], WB[2]);
  // body
  ballc(g, 13, 21 + dy, 12.8, 9.4, [WB[0], WB[1], WB[2]], { maxY: 30 });
  // belly
  ballc(g, 16, 25 + dy, 9, 5, ['#e6c8a0', '#cfa880', '#a8805c'], { maxY: 30 });
  for (const [x, y] of [[8, 17], [12, 15], [6, 22], [18, 18]]) { line(g, x, y + dy, x + 2, y + 1 + dy, WB[2]); }
  // front flippers (feet)
  const fa = o.flip || 0;
  ballc(g, 10 + fa, 28.4, 5.2, 3.5, [WB[1], WB[2], WB[3]], { maxY: 32 });
  ballc(g, 22 - fa, 28.4, 4.6, 3.3, [WB[1], WB[2], WB[3]], { maxY: 32 });
  for (const x of [7 + fa, 9 + fa, 11 + fa]) px(g, x, 30, WB[3]);
  // head
  const H = [18 + hx, 12 + hy + dy];
  ballc(g, H[0], H[1], 8.6, 8, [WB[0], WB[1], WB[2]]);
  // muzzle pad
  ballc(g, H[0] + 6, H[1] + 4.2, 6, 4.4, ['#ecd0a8', '#d6aa84', '#a8805c']);
  // whisker dots
  for (const [x, y] of [[0, 0], [2, 0], [4, 0], [1, 2], [3, 2], [5, 2]]) px(g, H[0] + 4 + x - 1, Math.round(H[1] + 4 + y), WB[3]);
  // nose
  ballc(g, H[0] + 11.2, H[1] + 1.5, 1.8, 1.3, ['#5a4a58', '#2a2030', '#100c14']);
  // mouth
  line(g, H[0] + 2, H[1] + 8.5, H[0] + 11, H[1] + 7.5, WB[3]);
  // tusks
  const tusk = (x, len) => {
    poly(g, [[x - 1.3, H[1] + 7.6], [x + 1.3, H[1] + 7.6], [x + 0.6, H[1] + 7.6 + len], [x - 0.2, H[1] + 7.6 + len + 1]], '#f8f0e0');
    line(g, x - 1, H[1] + 8, x - 0.2, H[1] + 7.6 + len, '#ffffff'); line(g, x + 1, H[1] + 8, x + 0.6, H[1] + 7.2 + len, '#c8b898');
  };
  tusk(H[0] + 5, 6); tusk(H[0] + 10, 5.2);
  // eye
  const ex = Math.round(H[0] + 2.5), ey = Math.round(H[1] - 3);
  if (o.eye === 'x') { for (let i = 0; i < 4; i++) { px(g, ex + i, ey + i, EYE_DK); px(g, ex + 3 - i, ey + i, EYE_DK); } }
  else if (o.eye === 'squeeze') { line(g, ex, ey, ex + 3, ey + 1.5, EYE_DK); line(g, ex, ey + 3, ex + 3, ey + 1.5, EYE_DK); }
  else {
    rect(g, ex, ey, 4, 4, o.angry ? '#ffd0c0' : '#ffffff');
    rect(g, ex + 1, ey + 1, 3, 3, o.angry ? '#e02a1a' : EYE_DK); px(g, ex + 1, ey + 1, '#ffffff');
    // brow
    const by = ey - 2;
    for (let i = 0; i < 6; i++) rect(g, ex - 1 + i, by + (o.angry ? Math.floor((5 - i) * 0.5) : 0), 1, 2, WB[3]);
  }
  // crown / helmet
  const cr = o.crown === 'off' ? null : H;
  if (cr) {
    const ctx0 = cr[0] - 3, cty = cr[1] - 8.4 + (o.crownDy || 0);
    rect(g, ctx0, cty + 2, 12, 3, WG[1]); rect(g, ctx0, cty + 2, 12, 1, WG[0]); rect(g, ctx0, cty + 4, 12, 1, WG[2]);
    for (let i = 0; i < 4; i++) { const x0 = ctx0 + i * 3 + (i === 3 ? 0 : 0); poly(g, [[x0, cty + 2], [x0 + 1.5, cty - 1.5], [x0 + 3, cty + 2]], WG[1]); px(g, Math.round(x0 + 1), Math.round(cty), WG[0]); px(g, Math.round(x0 + 1), Math.round(cty - 1), '#ff4a5a'); }
    px(g, ctx0 + 5, cty + 3, '#ff4a5a'); px(g, ctx0 + 2, cty + 3, '#4ac8ff'); px(g, ctx0 + 9, cty + 3, '#4ac8ff');
  }
  if (o.steam) {
    for (const [x, y, r] of [[30, H[1] - 2, 1.6], [28, H[1] - 5, 1.2], [31, H[1] + 3, 1]]) ballc(g, x, y, r, r, ['#ffffff', '#f0f6ff', '#c8d8ec']);
  }
  if (o.lines) { for (const [x, y, l] of [[0, 14, 5], [1, 19, 4], [0, 10, 3]]) { rect(g, x, y, l, 1, '#e8f2ff'); } }
  outline(c, 0.7);
  return c;
}
// ---------------------------------------------------------------- items & mechanics
const GD = ['#fff6b8', '#ffd23c', '#e09a1e', '#8a5010'];

function coinDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const rx = [5.6, 3.8, 1.3, 3.8][f];
  const cx = 8, cy = 8.2, ry = 6;
  if (rx < 2) {
    rect(g, 7, 2, 2, 12, GD[2]); rect(g, 7, 2, 1, 12, GD[1]); px(g, 7, 3, GD[0]);
  } else {
    ell(g, cx, cy, rx, ry, GD[2]);
    ell(g, cx, cy, rx - 1, ry - 1, GD[1]);
    ballc(g, cx - 0.3, cy - 0.4, rx - 1.6, ry - 1.7, [GD[0], GD[1], GD[1]]);
    if (rx > 4) {
      rect(g, 7, 5, 2, 7, GD[2]); rect(g, 7, 5, 1, 6, GD[3]); px(g, 6, 7, GD[2]); px(g, 9, 8, GD[2]);
      rect(g, 7, 5, 2, 1, GD[2]);
      px(g, 4, 4, '#ffffff'); px(g, 5, 3, '#ffffff');
    } else { rect(g, 7, 5, 2, 7, GD[2]); px(g, 6, 4, '#ffffff'); }
  }
  if (f === 0) { px(g, 13, 3, '#ffffff'); px(g, 13, 2, GD[0]); px(g, 13, 4, GD[0]); px(g, 12, 3, GD[0]); px(g, 14, 3, GD[0]); }
  outline(c, 0.65, '#3a1c08');
  return c;
}

function gemDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const TL = ['#c8fff4', '#2ed6c0', '#168a8a'], MG = ['#ffd0f4', '#e04ac8', '#8a2090'];
  const outer = [[8, 1.5], [13.5, 5], [13.5, 9.5], [8, 14.8], [2.5, 9.5], [2.5, 5]];
  poly(g, outer, TL[1]);
  poly(g, [[8, 1.5], [2.5, 5], [2.5, 9.5], [8, 14.8], [8, 8]], TL[1]);
  poly(g, [[8, 1.5], [13.5, 5], [13.5, 9.5], [8, 14.8], [8, 8]], MG[1]);
  // top facets
  poly(g, [[8, 1.5], [2.5, 5], [8, 6.6]], TL[0]); poly(g, [[8, 1.5], [13.5, 5], [8, 6.6]], MG[0]);
  poly(g, [[2.5, 5], [8, 6.6], [2.5, 9.5]], TL[1]); poly(g, [[13.5, 5], [8, 6.6], [13.5, 9.5]], MG[1]);
  poly(g, [[2.5, 9.5], [8, 6.6], [8, 14.8]], TL[2]); poly(g, [[13.5, 9.5], [8, 6.6], [8, 14.8]], MG[2]);
  // facet lines
  line(g, 8, 7, 8, 14, mix(TL[2], MG[2], 0.5));
  // sparkle
  const sp = [[5, 4], [11, 4], [11, 11], [5, 10]][f];
  px(g, sp[0], sp[1], '#ffffff'); px(g, sp[0] - 1, sp[1], '#ffffff'); px(g, sp[0] + 1, sp[1], '#ffffff'); px(g, sp[0], sp[1] - 1, '#ffffff'); px(g, sp[0], sp[1] + 1, '#ffffff');
  px(g, 7, 3, '#ffffff');
  outline(c, 0.7);
  return c;
}

function fishDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const OR = ['#ffc080', '#ff8a2a', '#c8501a'], SV = ['#ffffff', '#cfdcec', '#8da2c0'];
  // heart glow
  const hy = f ? 0 : 1;
  const heart = [[1, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [1, 2], [2, 2], [3, 2], [2, 3]];
  for (const [x, y] of heart) px(g, 6 + x, 2 + hy + y - 1, '#ff5a8a');
  px(g, 7, 2 + hy - 1 + 1 - 0, '#ffb0c8'); px(g, 7, 2 + hy, '#ffb0c8');
  // tail
  const ty = f ? 1 : 0;
  poly(g, [[4.5, 10.4 + ty * 0.5], [0.8, 7 + ty * 2], [1.2, 14 - ty * 2], [4.5, 11.6]], OR[1]);
  line(g, 4, 11, 1.5, 8.3 + ty * 2, OR[0]); line(g, 4, 11, 1.8, 13 - ty * 2, OR[2]);
  // body
  ballc(g, 9.5, 11, 6, 3.6, [SV[0], SV[1], SV[2]]);
  // orange back
  for (let y = 7; y < 11; y++) for (let x = 4; x < 16; x++) {
    const nx = (x + 0.5 - 9.5) / 6, ny = (y + 0.5 - 11) / 3.6;
    if (nx * nx + ny * ny <= 1 && ny < -0.2 + 0.2 * Math.sin(x)) px(g, x, y, ny < -0.7 ? OR[0] : OR[1]);
  }
  // fin
  poly(g, [[8, 7.6], [10, 5.2], [12, 7.8]], OR[2]);
  // gill & eye
  line(g, 11, 9.5, 11, 12.5, SV[2]);
  px(g, 13, 10, '#ffffff'); px(g, 13, 10, EYE_DK); px(g, 14, 9, '#ffffff'); rect(g, 13, 10, 1, 1, EYE_DK);
  px(g, 8, 12, SV[2]); px(g, 6, 11, SV[2]); px(g, 6, 13, SV[2]);
  outline(c, 0.68);
  return c;
}

function featherDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const dy = f ? 1 : 0;
  const A = [3, 14 + dy], B = [13, 2 + dy];
  const nx = 0.6, ny = 0.8;
  const w = (t) => 3.3 * Math.sin(Math.PI * (0.15 + 0.85 * t)) * (1 - t * 0.2);
  for (let i = 0; i <= 30; i++) {
    const t = i / 30;
    const x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t;
    const ww = w(t);
    for (const s of [-1, 1]) line(g, x, y, x + s * nx * ww * 1.0 - s * 0, y + s * ny * ww * 0.0 - 0, '#ffffff');
  }
  // vane polygon (more reliable)
  const side = (s, cols) => {
    const pts = [A];
    for (let i = 1; i <= 8; i++) { const t = i / 8; const ww = w(t) * s; pts.push([A[0] + (B[0] - A[0]) * t + 0.7 * ww, A[1] + (B[1] - A[1]) * t + 0.7 * ww]); }
    pts.push(B);
    poly(g, pts, cols);
  };
  g.clearRect(0, 0, 16, 16);
  const pts1 = [A], pts2 = [A];
  for (let i = 1; i <= 8; i++) {
    const t = i / 8, ww = w(t), bx = A[0] + (B[0] - A[0]) * t, by = A[1] + (B[1] - A[1]) * t;
    pts1.push([bx + 0.8 * ww, by + 0.6 * ww * 0.9 * -1 * -1 - 0.0]);
    pts2.push([bx - 0.8 * ww, by - 0.6 * ww]);
  }
  pts1.push(B); pts2.push(B);
  // perpendicular direction of the quill: quill dir (10,-12)/15.6 -> perp (0.77,0.64)
  const p1 = [A], p2 = [A];
  for (let i = 1; i <= 8; i++) {
    const t = i / 8, ww = w(t), bx = A[0] + (B[0] - A[0]) * t, by = A[1] + (B[1] - A[1]) * t;
    p1.push([bx + 0.77 * ww, by + 0.64 * ww]); p2.push([bx - 0.77 * ww, by - 0.64 * ww]);
  }
  p1.push(B); p2.push(B);
  poly(g, p1, '#a8c8f0'); poly(g, p2, '#ffffff');
  // barbs
  for (let i = 2; i < 9; i += 2) { const t = i / 10; const bx = A[0] + (B[0] - A[0]) * t, by = A[1] + (B[1] - A[1]) * t; px(g, Math.round(bx + 0.77 * w(t) * 0.6), Math.round(by + 0.64 * w(t) * 0.6), '#7ea8e0'); }
  for (let i = 2; i < 9; i += 2) { const t = i / 10; const bx = A[0] + (B[0] - A[0]) * t, by = A[1] + (B[1] - A[1]) * t; px(g, Math.round(bx - 0.77 * w(t) * 0.6), Math.round(by - 0.64 * w(t) * 0.6), '#d8e8fa'); }
  line(g, A[0] - 1, A[1] + 1.5, B[0] - 1, B[1] + 1, '#7ea8e0');
  line(g, A[0] - 1.5, A[1] + 2, A[0] + 2, A[1] - 1.5, '#7ea8e0');
  if (f) { px(g, 14, 9, '#ffffff'); px(g, 3, 4, '#bfe0ff'); } else { px(g, 14, 5, '#bfe0ff'); px(g, 3, 8, '#ffffff'); }
  outline(c, 0.6, '#1c3a78');
  return c;
}

function orbDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const cx = 8, cy = 8;
  ball(g, cx, cy, 6.4, 6.4, ['#ffffff', '#9fe4ff', '#3f94d8'], { lx: -0.5, ly: -0.6 });
  // inner glow
  ballc(g, cx + 0.5, cy + 0.5, 4.2, 4.2, ['#e4fbff', '#bff0ff', '#8cd4f4']);
  // swirl
  const ph = f * Math.PI;
  for (let i = 0; i < 22; i++) {
    const t = i / 22, a = ph + t * Math.PI * 3.4, r = 0.8 + t * 3.4;
    px(g, Math.round(cx - 0.5 + Math.cos(a) * r), Math.round(cy - 0.5 + Math.sin(a) * r), t > 0.5 ? '#ffffff' : '#6cc0f0');
  }
  px(g, 5, 4, '#ffffff'); px(g, 4, 5, '#ffffff'); px(g, 5, 3, '#ffffff');
  const sp = f ? [[12, 12], [3, 11]] : [[12, 4], [4, 12]];
  for (const [x, y] of sp) { px(g, x, y, '#ffffff'); px(g, x - 1, y, '#bfeaff'); px(g, x + 1, y, '#bfeaff'); px(g, x, y - 1, '#bfeaff'); px(g, x, y + 1, '#bfeaff'); }
  outline(c, 0.65, '#0c2a6a');
  return c;
}

function starDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const cx = 8, cy = 8.6, R = 7.3, r = 3.2;
  const pts = [];
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r : R; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
  const RB = ['#ff6a8a', '#ffa23c', '#fff04a', '#5ae88a', '#4ac8ff', '#b07aff'];
  g.fillStyle = '#ffd23c';
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (!inPoly(pts, x + 0.5, y + 0.5)) continue;
    const nx = (x + 0.5 - cx), ny = (y + 0.5 - cy);
    let col = nx + ny < -1.5 ? '#fff7b0' : nx + ny > 3 ? '#e8961e' : '#ffd23c';
    const band = ((x + y + f * 3) % 12);
    if (band < 6) col = mix(col, RB[band], 0.5);
    px(g, x, y, col);
  }
  px(g, 7, 6, '#ffffff'); px(g, 6, 7, '#ffffff'); px(g, 7, 7, '#ffffff');
  const sp = f ? [3, 12] : [12, 3];
  px(g, sp[0], sp[1], '#ffffff'); px(g, sp[0] - 1, sp[1], '#fff7b0'); px(g, sp[0] + 1, sp[1], '#fff7b0'); px(g, sp[0], sp[1] - 1, '#fff7b0'); px(g, sp[0], sp[1] + 1, '#fff7b0');
  outline(c, 0.65, '#5a2a08');
  return c;
}

function hourglassDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const GL = '#d8f4ff', SD = '#ffd060', SD2 = '#e09a28';
  poly(g, [[4, 2.5], [12, 2.5], [8.6, 8], [12, 13.5], [4, 13.5], [7.4, 8]], GL);
  poly(g, [[4, 2.5], [6, 2.5], [8, 7.5], [4.5, 13.5], [4, 13.5], [7, 8]], '#ffffff');
  const top = f ? 2 : 4;
  // upper sand
  const upper = [[5, 12 - top + 3 - 3]];
  void upper;
  for (let y = 4 + (f ? 1 : 0); y <= 6; y++) { const hw = 3.3 - (y - 2.5) * 0.65; rect(g, Math.round(8 - hw), y, Math.round(hw * 2), 1, y % 2 ? SD : SD2); }
  // lower pile
  poly(g, [[4.4, 13.5], [11.6, 13.5], [8, 10.6 + (f ? 0.8 : 0)]], SD); poly(g, [[8, 13.5], [11.6, 13.5], [8, 10.6 + (f ? 0.8 : 0)]], SD2);
  if (f) { px(g, 8, 8, SD); px(g, 8, 9, SD); } else { px(g, 8, 8, SD); }
  // caps + posts
  rect(g, 2, 0, 12, 2, GD[1]); rect(g, 2, 0, 12, 1, GD[0]); rect(g, 2, 1, 12, 1, GD[2]);
  rect(g, 2, 14, 12, 2, GD[1]); rect(g, 2, 14, 12, 1, GD[0]); rect(g, 2, 15, 12, 1, GD[2]);
  rect(g, 3, 2, 1, 12, GD[2]); rect(g, 12, 2, 1, 12, GD[2]);
  px(g, 3, 2, GD[0]);
  outline(c, 0.65, '#3a1c08');
  return c;
}

const KEYP = {
  gold: ['#fff6b8', '#ffd23c', '#c8861e'], ruby: ['#ffc0c8', '#ee3a4e', '#8a1428'], azure: ['#c0ecff', '#3aa6f2', '#1c58b0'],
};
function keyDraw(col, f) {
  const [c, g] = newCanvas(16, 16);
  const K = KEYP[col];
  // shaft
  line(g, 6.5, 6.5, 13, 13, K[2]); line(g, 6.5, 5.5, 12.8, 11.8, K[1]); line(g, 5.5, 6.5, 11.8, 12.8, K[1]);
  line(g, 5.6, 5.8, 11.6, 11.8, K[0]);
  // teeth
  rect(g, 11, 12, 2, 2, K[1]); px(g, 10, 13, K[2]); px(g, 14, 12, K[2]); px(g, 13, 14, K[2]);
  rect(g, 9, 10, 2, 2, K[1]); px(g, 8, 11, K[2]); px(g, 12, 10, K[2]); px(g, 11, 9, K[2]);
  px(g, 12, 13, K[2]); px(g, 10, 10, K[1]);
  // bow
  ell(g, 5, 5, 4, 4, K[2]); ell(g, 5, 5, 3.4, 3.4, K[1]); ell(g, 4.7, 4.7, 2.6, 2.6, K[0]);
  ell(g, 5, 5, 1.6, 1.6, '#000'); g.clearRect(4, 4, 2, 2);
  px(g, 3, 2, '#ffffff'); px(g, 2, 3, '#ffffff');
  const sp = f ? [2, 2] : [14, 14];
  px(g, sp[0], sp[1], '#ffffff'); px(g, sp[0] - 1, sp[1], K[0]); px(g, sp[0] + 1, sp[1], K[0]); px(g, sp[0], sp[1] - 1, K[0]); px(g, sp[0], sp[1] + 1, K[0]);
  outline(c, 0.68, '#2a1408');
  return c;
}

function doorDraw(col) {
  const [c, g] = newCanvas(16, 32);
  const K = KEYP[col];
  const W = ['#c89258', '#a06c3c', '#76492a', '#4a2c18'];
  const ST = ['#aab4c8', '#7e8aa4', '#58627c', '#323a52'];
  // stone arch frame
  rect(g, 0, 0, 16, 32, ST[1]);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 16; x++) if (hash(x, y, 6) > 0.9) px(g, x, y, ST[2]);
  rect(g, 0, 0, 16, 1, ST[0]); rect(g, 0, 0, 1, 32, ST[0]); rect(g, 15, 0, 1, 32, ST[2]);
  // door recess with arched top
  for (let y = 2; y < 32; y++) for (let x = 2; x < 14; x++) {
    if (y < 6) { const dx = x + 0.5 - 8, dy = y + 0.5 - 8; if (dx * dx + dy * dy > 36) continue; }
    const bx = (x - 2) % 4;
    let cc = bx === 0 ? W[2] : bx === 3 ? W[0] : W[1];
    if (hash(x, y, 8) > 0.9) cc = W[2];
    px(g, x, y, cc);
  }
  // arch outline
  for (let y = 1; y < 8; y++) for (let x = 1; x < 15; x++) {
    const dx = x + 0.5 - 8, dy = y + 0.5 - 8; const d = dx * dx + dy * dy;
    if (d > 36 && d <= 49 && y < 8) px(g, x, y, ST[3]);
  }
  rect(g, 1, 8, 1, 24, ST[3]); rect(g, 14, 8, 1, 24, ST[3]);
  // iron bands
  for (const by of [9, 26]) { rect(g, 2, by, 12, 2, '#3a4258'); rect(g, 2, by, 12, 1, '#6a7694'); for (const x of [3, 12]) px(g, x, by, K[1]); }
  // lock plate
  rect(g, 4, 14, 8, 9, K[2]); rect(g, 4, 14, 8, 1, K[0]); rect(g, 4, 14, 1, 9, K[0]); rect(g, 5, 15, 6, 7, K[1]); rect(g, 5, 15, 6, 1, K[0]);
  rect(g, 10, 15, 1, 7, K[2]); rect(g, 5, 21, 6, 1, K[2]);
  ell(g, 8, 17.6, 1.6, 1.6, '#2a1408'); rect(g, 7, 18, 2, 3, '#2a1408');
  px(g, 5, 15, '#ffffff');
  for (const [x, y] of [[4, 14], [11, 14], [4, 22], [11, 22]]) px(g, x, y, K[2]);
  // bottom sill
  rect(g, 0, 31, 16, 1, ST[3]); rect(g, 1, 30, 14, 1, ST[2]);
  // clear outer arch corners
  for (let y = 0; y < 6; y++) for (let x = 0; x < 16; x++) {
    const dx = x + 0.5 - 8, dy = y + 0.5 - 8; if (dx * dx + dy * dy > 56) g.clearRect(x, y, 1, 1);
  }
  outline(c, 0.7);
  return c;
}

function signDraw() {
  const [c, g] = newCanvas(16, 16);
  const W = ['#e6b878', '#c08a50', '#8f5f36', '#5a3a20'];
  rect(g, 7, 9, 2, 7, W[2]); rect(g, 7, 9, 1, 7, W[1]);
  rect(g, 1, 1, 14, 9, W[1]); rect(g, 1, 1, 14, 1, W[0]); rect(g, 1, 9, 14, 1, W[2]); rect(g, 1, 1, 1, 9, W[0]); rect(g, 14, 1, 1, 9, W[2]);
  for (const y of [3, 5, 7]) { rect(g, 3, y, y === 7 ? 6 : 10, 1, W[3]); }
  px(g, 2, 2, W[3]); px(g, 13, 2, W[3]); px(g, 2, 8, W[3]); px(g, 13, 8, W[3]);
  px(g, 11, 7, W[3]); px(g, 12, 7, W[3]);
  rect(g, 4, 15, 8, 1, '#5fc252'); px(g, 5, 14, '#5fc252'); px(g, 10, 14, '#44a043');
  outline(c, 0.7);
  return c;
}

function springDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const M = ['#f4f8ff', '#b4c2d8', '#6a7a98', '#343e5a'];
  const PD = ['#ff9a8a', '#ee3a3a', '#a01828'];
  rect(g, 2, 14, 12, 2, M[2]); rect(g, 2, 14, 12, 1, M[0]); rect(g, 2, 15, 12, 1, M[3]);
  const top = f ? 5 : 9;   // pad bottom
  // coil
  const y0 = top + 3, y1 = 13;
  for (let y = y0; y <= y1; y++) {
    const k = (y - y0);
    const w = k % 4;
    if (w === 0 || w === 1) { rect(g, 4, y, 8, 1, w === 0 ? M[0] : M[1]); px(g, 3 + (w === 0 ? 1 : 0), y, M[3]); }
    else { rect(g, 4 + 1, y, 6, 1, M[2]); px(g, 4, y, M[3]); px(g, 11, y, M[3]); }
  }
  // pad
  rect(g, 1, top, 14, 3, PD[1]); rect(g, 1, top, 14, 1, PD[0]); rect(g, 1, top + 2, 14, 1, PD[2]);
  px(g, 1, top, PD[2]); px(g, 14, top, PD[2]); px(g, 1, top + 2, PD[2]); px(g, 14, top + 2, PD[2]);
  rect(g, 3, top + 1, 3, 1, '#ffffff');
  if (f) { px(g, 3, 3, '#ffffff'); px(g, 12, 2, '#ffffff'); }
  outline(c, 0.7);
  return c;
}

function checkpointDraw(on, f) {
  const [c, g] = newCanvas(16, 32);
  const M = ['#e8eef6', '#aab6c8', '#6a7690', '#343e5a'];
  // base
  rect(g, 3, 28, 10, 4, '#7c8aa4'); rect(g, 3, 28, 10, 1, '#b4c2d8'); rect(g, 3, 31, 10, 1, '#3a4660'); rect(g, 12, 28, 1, 4, '#58647e');
  // pole
  rect(g, 6, 4, 2, 24, M[1]); rect(g, 6, 4, 1, 24, M[0]); rect(g, 7, 4, 1, 24, M[2]);
  if (!on) {
    ball(g, 7, 3.5, 2.6, 2.6, ['#e4e8ee', '#a0a8b8', '#6a7284']);
    // limp grey flag
    poly(g, [[8, 6], [13, 9], [14, 13], [8, 16]], '#8a94a4');
    poly(g, [[8, 6], [12, 8.3], [8, 11]], '#b4bccb');
    line(g, 8, 15.5, 13.6, 12.5, '#5a6478');
  } else {
    ball(g, 7, 3.5, 2.6, 2.6, ['#fffbd0', '#ffd23c', '#e09a1e']);
    px(g, 5, 2, '#ffffff'); if (f) { px(g, 10, 1, '#ffffff'); px(g, 4, 5, '#fff7b0'); } else { px(g, 3, 3, '#ffffff'); px(g, 10, 4, '#fff7b0'); }
    const w = f ? 1 : -1;
    const top = [[8, 6], [10, 5.6 - w * 0.4], [12, 6.2 + w * 0.4], [15, 5.8 - w * 0.2]];
    const bot = [[15, 12.4 - w * 0.4], [12, 13.6 + w * 0.4], [10, 12.8 - w * 0.4], [8, 14]];
    poly(g, [...top, ...bot], '#2fd8c4');
    poly(g, [[8, 6], [10, 5.6 - w * 0.4], [12, 6.2 + w * 0.4], [15, 5.8 - w * 0.2], [15, 8], [12, 8.4], [10, 8], [8, 8.4]], '#8affea');
    poly(g, [[8, 11], [10, 10.8], [12, 11.2], [15, 10.6], [15, 12.4 - w * 0.4], [12, 13.6 + w * 0.4], [10, 12.8 - w * 0.4], [8, 14]], '#1a98b0');
    // star emblem
    px(g, 11, 9, '#ffffff'); px(g, 10, 9, '#fff7b0'); px(g, 12, 9, '#fff7b0'); px(g, 11, 8, '#fff7b0'); px(g, 11, 10, '#fff7b0');
  }
  outline(c, 0.7);
  return c;
}

function gooalDummy() {}
function goalDraw(f) {
  const [c, g] = newCanvas(32, 32);
  const SN = ['#ffffff', '#eaf4ff', '#bcd6f0', '#8fb2d8'];
  // dome
  const cx = 16, cy = 31;
  for (let y = 12; y < 32; y++) for (let x = 0; x < 32; x++) {
    const dx = (x + 0.5 - cx) / 15.6, dy = (y + 0.5 - cy) / 18.4;
    if (dx * dx + dy * dy > 1) continue;
    const row = Math.floor((y - 12) / 5), off = (row & 1) * 4;
    const lx = (x + off) % 8, ly = (y - 12) % 5;
    let col = SN[1];
    const l = dx * -0.5 + dy * -0.7;
    if (l > 0.35) col = SN[2]; else if (l < -0.55) col = SN[0];
    if (ly === 4) col = SN[3]; else if (lx === 7) col = mix(col, SN[3], 0.8);
    px(g, x, y, col);
  }
  // tunnel entrance
  rect(g, 8, 22, 16, 10, SN[1]); ballc(g, 16, 23, 8, 6, [SN[0], SN[1], SN[2]], { maxY: 24 });
  for (let y = 22; y < 32; y++) for (let x = 8; x < 24; x++) { const ly = (y - 22) % 5; if (ly === 4 && y > 23) px(g, x, y, SN[3]); }
  rect(g, 8, 24, 1, 8, SN[2]); rect(g, 23, 24, 1, 8, SN[3]); rect(g, 8, 23, 16, 1, SN[0]);
  // doorway
  const gl = f ? ['#fff6c0', '#ffe27a', '#ffb23c'] : ['#fff0a0', '#ffd24a', '#ff9a2a'];
  for (let y = 24; y < 32; y++) for (let x = 11; x < 21; x++) {
    const dx = x + 0.5 - 16, dy = y + 0.5 - 25;
    if (y < 27 && dx * dx / 25 + (dy * dy) / 12 > 1) continue;
    const t = (y - 24) / 8;
    px(g, x, y, t < 0.3 ? gl[0] : t < 0.7 ? gl[1] : gl[2]);
  }
  rect(g, 11, 27, 1, 5, '#3a2a28'); rect(g, 20, 27, 1, 5, '#3a2a28');
  for (const x of [13, 18]) px(g, x, f ? 28 : 29, '#ffffff');
  // flag
  rect(g, 16, 1, 1, 11, '#7a5a3a'); px(g, 16, 1, '#ffd23c');
  const w = f ? 1 : 0;
  poly(g, [[17, 2], [21, 2 + w * 0.5], [25, 2.8 - w * 0.5], [25, 6.6 - w * 0.5], [21, 6 + w * 0.5], [17, 7]], '#ff5a6a');
  poly(g, [[17, 2], [21, 2 + w * 0.5], [25, 2.8 - w * 0.5], [25, 4], [21, 3.6 + w * 0.5], [17, 4]], '#ff9aa4');
  px(g, 21, 4, '#ffffff');
  outline(c, 0.7);
  return c;
}

function sawDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const cx = 8, cy = 8;
  const off = f * (Math.PI / 8);
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = off + (i * Math.PI * 2) / n;
    const a1 = a - 0.38, a2 = a + 0.2;
    poly(g, [[cx + Math.cos(a1) * 5, cy + Math.sin(a1) * 5], [cx + Math.cos(a + 0.18) * 7.4, cy + Math.sin(a + 0.18) * 7.4], [cx + Math.cos(a2) * 5.4, cy + Math.sin(a2) * 5.4]], '#e4f0ff');
    line(g, cx + Math.cos(a1) * 5, cy + Math.sin(a1) * 5, cx + Math.cos(a + 0.18) * 7.2, cy + Math.sin(a + 0.18) * 7.2, '#ffffff');
  }
  ball(g, cx, cy, 5.6, 5.6, ['#f4faff', '#b8c8dc', '#6e82a4']);
  // holes
  for (let i = 0; i < 4; i++) { const a = off * 2 + (i * Math.PI) / 2 + Math.PI / 4; const hx = Math.round(cx - 0.5 + Math.cos(a) * 3.2), hy = Math.round(cy - 0.5 + Math.sin(a) * 3.2); px(g, hx, hy, '#3a4a6c'); }
  ell(g, cx, cy, 1.8, 1.8, '#3a4a6c'); px(g, 7, 7, '#8fa8d0'); px(g, 8, 8, '#1c2848');
  outline(c, 0.7);
  return c;
}

function heartDraw(full) {
  const [c, g] = newCanvas(8, 8);
  const rows = ['.#.#.', '#####', '#####', '.###.', '..#..'];
  if (full) {
    const P = { '#': '#ff3a52' };
    art(g, rows, P, 2, 1);
    px(g, 2, 2, '#ffa0b0'); px(g, 3, 2, '#ff6a80'); px(g, 3, 3, '#ff6a80');
    px(g, 6, 3, '#b01830'); px(g, 5, 4, '#b01830'); px(g, 4, 5, '#b01830');
  } else {
    art(g, rows, { '#': '#4c4058' }, 2, 1);
    px(g, 2, 2, '#6a5c78'); px(g, 6, 3, '#34283e');
  }
  outline(c, 0.75);
  return c;
}

// ---------------------------------------------------------------- platform pieces
function platDraw(kind, part, th) {
  const [c, g] = newCanvas(16, 8);
  const P = pal(th);
  const L = part === 'l', R = part === 'r';
  if (kind === 'plat') {
    let B, top, bot;
    if (th === 'ice') { B = ['#d4eaf8', '#9ab6d8', '#6c88b4', '#445a88']; top = '#ffffff'; }
    else if (th === 'forest') { B = P.wood; top = '#68c852'; }
    else if (th === 'cave') { B = ['#9a92d0', '#6f66ac', '#4c4580', '#2e2a58']; top = '#c8bcff'; }
    else { B = ['#8a8494', '#5e5868', '#403a4a', '#241f2c']; top = '#ff9a3a'; }
    rect(g, 0, 1, 16, 6, B[1]);
    rect(g, 0, 1, 16, 1, B[0]); rect(g, 0, 5, 16, 1, B[2]); rect(g, 0, 6, 16, 1, B[3]);
    for (let x = 0; x < 16; x++) if (hash(x, 3, 14) > 0.7) px(g, x, 3, B[2]), px(g, x, 2, B[0]);
    // top layer
    rect(g, 0, 0, 16, 1, top);
    if (th === 'ice') { rect(g, 0, 1, 16, 1, '#e4f2fc'); for (const x of [2, 3, 8, 12]) px(g, x, 2, '#bcd8ee'); for (const x of [4, 11]) { px(g, x, 7, '#bcd8ee'); } px(g, 4, 7, '#d4ecf8'); px(g, 11, 7, '#d4ecf8'); px(g, 11, 6, '#d4ecf8'); }
    if (th === 'forest') { for (const x of [1, 5, 9, 13]) { px(g, x, 0, '#9fea62'); } for (const x of [3, 7, 11]) px(g, x, 1, '#44a043'); px(g, 6, 7, '#44a043'); px(g, 6, 6, '#63c34c'); px(g, 12, 7, '#44a043'); }
    if (th === 'cave') { for (const x of [3, 11]) { px(g, x, 3, '#7ff7e6'); px(g, x, 4, '#25b8a8'); } px(g, 7, 7, '#7ff7e6'); px(g, 7, 6, '#35b09a'); }
    if (th === 'volcano') { for (const x of [3, 7, 11]) { px(g, x, 3, '#ff7a2a'); px(g, x, 4, '#e8581e'); } px(g, 7, 7, '#ff7a2a'); }
    // rivets
    for (const x of [7, 8]) px(g, x, 4, B[3]);
    px(g, 7, 3, B[0]);
    if (L) { for (let y = 0; y < 8; y++) px(g, 0, y, y === 0 || y === 7 ? 0 : B[3]); g.clearRect(0, 0, 1, 1); g.clearRect(0, 7, 1, 1); px(g, 1, 0, top); px(g, 1, 1, B[0]); px(g, 1, 3, B[0]); px(g, 2, 4, B[3]); px(g, 3, 4, B[0]); g.clearRect(0, 0, 2, 0); px(g, 1, 7, B[3]); }
    if (R) { for (let y = 0; y < 8; y++) px(g, 15, y, B[3]); g.clearRect(15, 0, 1, 1); g.clearRect(15, 7, 1, 1); px(g, 14, 1, B[1]); px(g, 14, 2, B[2]); px(g, 12, 4, B[3]); px(g, 13, 4, B[0]); }
    if (!L && !R) { px(g, 0, 0, top); }
  } else {
    // drop platform: crumbly slab with cracks
    const S0 = P.stone;
    const D = [mix(S0[0], '#f0d8a0', 0.55), mix(S0[1], '#d8b878', 0.6), mix(S0[2], '#a88858', 0.6), mix(S0[3], '#5a4430', 0.6)];
    rect(g, 0, 0, 16, 7, D[1]);
    for (let y = 0; y < 7; y++) for (let x = 0; x < 16; x++) { const n = hash(x + (part === 'm' ? 0 : part === 'l' ? 1 : 2) * 0, y, 17); if (n < 0.15) px(g, x, y, D[2]); else if (n > 0.9) px(g, x, y, D[0]); }
    rect(g, 0, 0, 16, 1, D[0]); rect(g, 0, 1, 16, 1, mix(D[0], D[1], 0.5)); rect(g, 0, 5, 16, 1, D[2]); rect(g, 0, 6, 16, 1, D[3]);
    // cracks
    line(g, 5, 1, 6, 3, D[3]); line(g, 6, 3, 5, 5, D[3]); line(g, 6, 3, 8, 4, D[3]);
    line(g, 12, 2, 11, 4, D[3]); line(g, 11, 4, 12, 6, D[3]);
    // hanging chips
    px(g, 3, 7, D[2]); px(g, 9, 7, D[2]); px(g, 10, 7, D[3]); px(g, 14, 7, D[2]);
    // warning chevrons on the face
    px(g, 8, 2, '#ffb02a'); px(g, 9, 3, '#ffb02a'); px(g, 8, 4, '#ffb02a');
    if (L) { for (let y = 0; y < 7; y++) px(g, 0, y, D[3]); g.clearRect(0, 0, 1, 1); px(g, 1, 6, D[3]); }
    if (R) { for (let y = 0; y < 7; y++) px(g, 15, y, D[3]); g.clearRect(15, 0, 1, 1); px(g, 14, 6, D[3]); }
  }
  // seamless outline: only along top edge / ends: do an outline inside the 8px box (bottom row reserved)
  outline(c, 0.7);
  return c;
}
// ---------------------------------------------------------------- sprite dispatch
const SPRITE_PAINT = {
  ...HERO_FRAMES,
  crab_walk: (f) => crabDraw(f, false), crab_squash: () => crabDraw(0, true),
  urchin_walk: (f) => urchinDraw(f), bat_fly: (f) => batDraw(f),
  hopper_idle: () => hopperDraw(false), hopper_jump: () => hopperDraw(true),
  cannon: () => cannonDraw(), cannonball: () => ballDraw('cannonball'), snowball: () => ballDraw('snowball'),
  drone: (f) => droneDraw(f),
  slammer_idle: () => slammerDraw(false), slammer_angry: () => slammerDraw(true),
  walrus_walk: (f) => walrusDraw({ dy: f ? -1 : 0, flip: f ? 2 : -1 }),
  walrus_hurt: () => walrusDraw({ eye: 'squeeze', dy: 1, hx: -1, hy: 1, crownDy: 3, flip: -2 }),
  walrus_charge: (f) => walrusDraw({ angry: true, hx: 2, hy: 2, dy: f ? 0 : 1, flip: f ? 3 : -3, steam: true, lines: true, crownDy: 1 }),
  coin: coinDraw, gem: gemDraw, fish: fishDraw, feather: featherDraw, orb: orbDraw, star: starDraw, hourglass: hourglassDraw,
  key_gold: (f) => keyDraw('gold', f), key_ruby: (f) => keyDraw('ruby', f), key_azure: (f) => keyDraw('azure', f),
  door_gold: () => doorDraw('gold'), door_ruby: () => doorDraw('ruby'), door_azure: () => doorDraw('azure'),
  sign: () => signDraw(), spring: springDraw,
  checkpoint_off: () => checkpointDraw(false, 0), checkpoint_on: (f) => checkpointDraw(true, f),
  goal: goalDraw, saw: sawDraw,
  heart: (f) => heartDraw(f === 0),
};
const _sprites = new Map();
export function getSprite(name, frame = 0, themeId = 'ice') {
  const def = SPRITES[name];
  const n = def ? def.n : 1;
  const f = (((frame | 0) % n) + n) % n;
  const themed = /^(plat|drop)_[lmr]$/.test(name);
  const th = PAL[themeId] ? themeId : 'ice';
  const key = name + '|' + f + (themed ? '|' + th : '');
  let c = _sprites.get(key);
  if (c) return c;
  if (def) {
    if (themed) c = platDraw(name.slice(0, 4), name[5], th);
    else if (SPRITE_PAINT[name]) c = SPRITE_PAINT[name](f);
  }
  if (!c) { // placeholder
    const [cc, g] = newCanvas(def ? def.w : 16, def ? def.h : 16); c = cc;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) px(g, x, y, ((x >> 2) + (y >> 2)) & 1 ? '#ff00ff' : '#400040');
  }
  _sprites.set(key, c);
  return c;
}

// entity type -> representative sprite name(s)
export const ENTITY_SPRITE = {
  start: 'hero_idle', goal: 'goal', checkpoint: 'checkpoint_off', sign: 'sign',
  crab: 'crab_walk', urchin: 'urchin_walk', bat: 'bat_fly', hopper: 'hopper_idle', cannon: 'cannon', drone: 'drone',
  slammer: 'slammer_idle', walrus: 'walrus_walk',
  coin: 'coin', gem: 'gem', fish: 'fish', feather: 'feather', orb: 'orb', star: 'star', hourglass: 'hourglass',
  key: 'key_gold', door: 'door_gold', spring: 'spring', platform: 'plat_m', dropplat: 'drop_m', saw: 'saw',
};

// palette icon: kind 'tile' (id = tile id) or 'ent' (id = entity type). Returns an integer-scaled canvas (size x size).
const _icons = new Map();
export function iconCanvas(kind, id, themeId = 'ice', size = 32) {
  const th = PAL[themeId] ? themeId : 'ice';
  const key = kind + '|' + id + '|' + th + '|' + size;
  let out = _icons.get(key);
  if (out) return out;
  let parts = []; // [canvas, x, y]
  let w = 16, h = 16;
  try {
    if (kind === 'tile') {
      parts = [[getTile(th, Number(id), 15, 0), 0, 0]];
    } else {
      const type = String(id);
      if (type === 'platform' || type === 'dropplat') {
        const p = type === 'platform' ? 'plat' : 'drop';
        if (size >= 48) { parts = [[getSprite(p + '_l', 0, th), 0, 0], [getSprite(p + '_m', 0, th), 16, 0], [getSprite(p + '_r', 0, th), 32, 0]]; w = 48; }
        else { parts = [[getSprite(p + '_l', 0, th), 0, 0], [getSprite(p + '_r', 0, th), 16, 0]]; w = 32; }
        h = 8;
      } else {
        const sn = ENTITY_SPRITE[type];
        const s = sn && getSprite(sn, 0, th);
        if (s) { parts = [[s, 0, 0]]; w = s.width; h = s.height; }
        else {
          const [cc, g] = newCanvas(16, 16);
          for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(g, x, y, ((x >> 2) + (y >> 2)) & 1 ? '#ff00ff' : '#400040');
          parts = [[cc, 0, 0]];
        }
      }
    }
  } catch (e) { parts = []; }
  const [nat, ng] = newCanvas(w, h);
  for (const [cv, x, y] of parts) ng.drawImage(cv, x, y);
  const [o, og] = newCanvas(size, size);
  const sc = Math.max(1, Math.floor(size / Math.max(w, h)));
  let dw = w * sc, dh = h * sc;
  if (w > size || h > size) { const k = size / Math.max(w, h); dw = Math.max(1, Math.round(w * k)); dh = Math.max(1, Math.round(h * k)); }
  og.imageSmoothingEnabled = false;
  og.drawImage(nat, Math.floor((size - dw) / 2), Math.floor((size - dh) / 2), dw, dh);
  _icons.set(key, o);
  return o;
}

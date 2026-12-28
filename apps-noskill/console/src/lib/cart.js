import { deflateSync, inflateSync } from 'fflate';
import { SFX_COUNT, SFX_STEPS, INSTRUMENTS, PATTERNS, PAT_ROWS, ORDER_MAX, DEFAULT_CODE } from './spec.js';

export function newSfx() {
  return { speed: 8, loopStart: 0, loopEnd: 0, steps: new Uint8Array(SFX_STEPS * 4) };
}
export function newInstrument(i = 0) {
  return { name: 'inst' + i, wave: 3, vol: 12, a: 0, d: 6, s: 8, r: 5, vib: 0 };
}
export function newPattern() {
  const cells = new Uint8Array(PAT_ROWS * 4 * 3);
  for (let i = 0; i < PAT_ROWS * 4; i++) cells[i * 3 + 2] = 15;
  return { len: 32, speed: 15, cells };
}
export function newCart() {
  return {
    title: 'untitled',
    author: '',
    description: '',
    code: DEFAULT_CODE,
    gfx: new Uint8Array(128 * 128),
    flags: new Uint8Array(256),
    map: new Uint8Array(128 * 64),
    sfx: Array.from({ length: SFX_COUNT }, newSfx),
    song: {
      instruments: Array.from({ length: INSTRUMENTS }, (_, i) => newInstrument(i)),
      patterns: Array.from({ length: PATTERNS }, newPattern),
      order: [0],
      loop: 0,
    },
    label: null, // Uint8Array(128*128) or null
  };
}

export function cloneCart(c) {
  return deserialize(serialize(c));
}

// ---------- binary serialisation ----------
class W {
  constructor() {
    this.b = [];
  }
  u8(v) { this.b.push(v & 255); }
  u16(v) { this.b.push(v & 255, (v >> 8) & 255); }
  u32(v) { this.b.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255); }
  bytes(a) { for (let i = 0; i < a.length; i++) this.b.push(a[i]); }
  str(s) { const e = new TextEncoder().encode(s); this.u32(e.length); this.bytes(e); }
}
class R {
  constructor(a) { this.a = a; this.p = 0; }
  u8() { if (this.p >= this.a.length) throw new Error('cart data truncated'); return this.a[this.p++]; }
  u16() { return this.u8() | (this.u8() << 8); }
  u32() { return (this.u8() | (this.u8() << 8) | (this.u8() << 16) | (this.u8() << 24)) >>> 0; }
  bytes(n) { if (this.p + n > this.a.length) throw new Error('cart data truncated'); const r = this.a.subarray(this.p, this.p + n); this.p += n; return r; }
  str() { const n = this.u32(); return new TextDecoder().decode(this.bytes(n)); }
}
const packNibbles = (a) => { const o = new Uint8Array(a.length >> 1); for (let i = 0; i < o.length; i++) o[i] = (a[2 * i] & 15) | ((a[2 * i + 1] & 15) << 4); return o; };
const unpackNibbles = (a, n) => { const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = (a[i >> 1] >> ((i & 1) * 4)) & 15; return o; };

export function serialize(c) {
  const w = new W();
  w.str(JSON.stringify({ title: c.title, author: c.author, description: c.description }));
  w.str(c.code);
  w.bytes(packNibbles(c.gfx));
  w.bytes(c.flags);
  w.bytes(c.map);
  for (const s of c.sfx) { w.u8(s.speed); w.u8(s.loopStart); w.u8(s.loopEnd); w.bytes(s.steps); }
  for (const i of c.song.instruments) {
    w.u8(i.wave); w.u8(i.vol); w.u8(i.a); w.u8(i.d); w.u8(i.s); w.u8(i.r); w.u8(i.vib);
    const nm = new TextEncoder().encode(i.name.slice(0, 12)); w.u8(nm.length); w.bytes(nm);
  }
  for (const p of c.song.patterns) { w.u8(p.len); w.u8(p.speed); w.bytes(p.cells); }
  w.u8(c.song.order.length); w.bytes(c.song.order); w.u8(c.song.loop < 0 ? 255 : c.song.loop);
  w.u8(c.label ? 1 : 0);
  if (c.label) w.bytes(packNibbles(c.label));
  const raw = Uint8Array.from(w.b);
  const z = deflateSync(raw, { level: 9 });
  const out = new Uint8Array(8 + z.length);
  out.set([0x50, 0x47, 0x4e, 0x31]); // "PGN1"
  new DataView(out.buffer).setUint32(4, raw.length, true);
  out.set(z, 8);
  return out;
}

export function deserialize(bytes) {
  if (bytes.length < 8 || bytes[0] !== 0x50 || bytes[1] !== 0x47 || bytes[2] !== 0x4e || bytes[3] !== 0x31) throw new Error('not a Penguin Console cart (bad signature)');
  const rawLen = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true);
  let raw;
  try { raw = inflateSync(bytes.subarray(8)); } catch (e) { throw new Error('cart data is corrupt (' + e.message + ')'); }
  if (raw.length !== rawLen) throw new Error('cart data length mismatch');
  const r = new R(raw);
  const c = newCart();
  const meta = JSON.parse(r.str());
  c.title = meta.title || 'untitled'; c.author = meta.author || ''; c.description = meta.description || '';
  c.code = r.str();
  c.gfx = unpackNibbles(r.bytes(8192), 16384);
  c.flags = Uint8Array.from(r.bytes(256));
  c.map = Uint8Array.from(r.bytes(8192));
  for (const s of c.sfx) { s.speed = r.u8(); s.loopStart = r.u8(); s.loopEnd = r.u8(); s.steps = Uint8Array.from(r.bytes(SFX_STEPS * 4)); }
  for (const i of c.song.instruments) {
    i.wave = r.u8(); i.vol = r.u8(); i.a = r.u8(); i.d = r.u8(); i.s = r.u8(); i.r = r.u8(); i.vib = r.u8();
    const n = r.u8(); i.name = new TextDecoder().decode(r.bytes(n));
  }
  for (const p of c.song.patterns) { p.len = r.u8(); p.speed = r.u8(); p.cells = Uint8Array.from(r.bytes(PAT_ROWS * 4 * 3)); }
  const n = r.u8(); c.song.order = Array.from(r.bytes(n)).slice(0, ORDER_MAX);
  const lp = r.u8(); c.song.loop = lp === 255 ? -1 : lp;
  c.label = r.u8() ? unpackNibbles(r.bytes(8192), 16384) : null;
  return c;
}

// ---------- PNG cartridge (data hidden in the low 2 bits of R, G and B) ----------
import { PALETTE_RGB, FONT } from './spec.js';

export const CART_W = 320;
const HDR = 12; // magic(4) len(4) crc(4)
function crc32(a) {
  let c, crc = ~0;
  for (let i = 0; i < a.length; i++) {
    c = (crc ^ a[i]) & 255;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return ~crc >>> 0;
}

function fillRect(img, w, x, y, rw, rh, rgb) {
  for (let j = y; j < y + rh; j++) for (let i = x; i < x + rw; i++) {
    const o = (j * w + i) * 4; img[o] = rgb[0]; img[o + 1] = rgb[1]; img[o + 2] = rgb[2]; img[o + 3] = 255;
  }
}
function drawText(img, w, str, x, y, scale, rgb) {
  for (const ch of str) {
    const code = Math.min(255, ch.charCodeAt(0));
    for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 3; gx++) if (FONT[code * 15 + gy * 3 + gx]) fillRect(img, w, x + gx * scale, y + gy * scale, scale, scale, rgb);
    x += 4 * scale;
  }
}

// Renders the artwork of the cartridge sleeve into RGBA pixels and returns {rgba,w,h}
export function renderCartArt(cart, neededBytes) {
  const w = CART_W;
  const minH = 384;
  const capBytesPerRow = Math.floor((w * 6) / 8);
  const h = Math.max(minH, Math.ceil(neededBytes / capBytesPerRow) + 8);
  const img = new Uint8ClampedArray(w * h * 4);
  // body: vertical gradient in ice blues
  for (let y = 0; y < h; y++) {
    const t = Math.min(1, y / minH);
    const r = 24 + 14 * (1 - t), g = 30 + 20 * (1 - t), b = 62 + 30 * (1 - t);
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      // subtle dither pattern
      const d = ((x + y) & 1) * 2;
      img[o] = r + d; img[o + 1] = g + d; img[o + 2] = b + d; img[o + 3] = 255;
    }
  }
  const C = (i) => PALETTE_RGB[i];
  // header band
  fillRect(img, w, 0, 0, w, 36, C(1));
  fillRect(img, w, 0, 34, w, 2, C(7));
  drawText(img, w, 'PENGUIN CONSOLE', 12, 11, 3, C(9));
  // little penguin badge
  const badge = ['..0000..', '.000000.', '.090900.', '.00AA00.', '0099990', '0099990', '.09999.', '..AA.AA.'];
  const bc = { 0: C(0), 9: C(9), A: C(10) };
  badge.forEach((row, j) => [...row].forEach((ch, i) => { if (bc[ch]) fillRect(img, w, w - 44 + i * 4, 3 + j * 4, 4, 4, bc[ch]); }));
  // label window
  const lx = (w - 272) / 2;
  fillRect(img, w, lx - 4, 48, 280, 280, C(0));
  fillRect(img, w, lx - 2, 50, 276, 276, C(15));
  fillRect(img, w, lx, 52, 272, 272, C(0));
  const lab = cart.label;
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const col = lab ? C(lab[y * 128 + x] & 15) : C(1);
    fillRect(img, w, lx + 8 + x * 2, 60 + y * 2, 2, 2, col);
  }
  if (!lab) drawText(img, w, 'NO LABEL', lx + 8 + 128 - 4 * 8 * 3 / 2 + 0, 60 + 120, 3, C(15));
  // title strip
  fillRect(img, w, 12, 338, w - 24, 38, C(0));
  const title = (cart.title || 'untitled').toUpperCase().slice(0, 24);
  drawText(img, w, title, 20, 343, 4, C(10));
  drawText(img, w, ((cart.author ? 'BY ' + cart.author : 'PENGUIN-16 CARTRIDGE') + '').toUpperCase().slice(0, 60), 20, 366, 1, C(8));
  return { rgba: img, w, h };
}

export function embed(rgba, payload) {
  const total = HDR + payload.length;
  const cap = Math.floor((rgba.length / 4) * 6 / 8);
  if (total > cap) throw new Error('cartridge image too small for data');
  const bytes = new Uint8Array(total);
  bytes.set([0x50, 0x4e, 0x47, 0x38]); // "PNG8"
  const dv = new DataView(bytes.buffer);
  dv.setUint32(4, payload.length, true);
  dv.setUint32(8, crc32(payload), true);
  bytes.set(payload, HDR);
  const totalBits = total * 8;
  let bit = 0;
  for (let px = 0; bit < totalBits; px++) {
    for (let ch = 0; ch < 3; ch++) {
      let v = 0;
      for (let k = 0; k < 2; k++) {
        const b = bit < totalBits ? (bytes[bit >> 3] >> (bit & 7)) & 1 : 0;
        v |= b << k; bit++;
      }
      const o = px * 4 + ch;
      rgba[o] = (rgba[o] & 0xfc) | v;
    }
  }
}

function extractBits(rgba, nBytes, startBit) {
  const out = new Uint8Array(nBytes);
  const totalBits = nBytes * 8;
  let bit = 0, ib = startBit;
  while (bit < totalBits) {
    const px = Math.floor(ib / 6), ch = Math.floor((ib % 6) / 2);
    const v = rgba[px * 4 + ch] & 3;
    // ib is always even so a pair of bits comes from one channel byte
    for (let k = 0; k < 2 && bit < totalBits; k++, bit++) out[bit >> 3] |= ((v >> k) & 1) << (bit & 7);
    ib += 2;
  }
  return out;
}

export function extract(rgba) {
  if (rgba.length < HDR * 8) throw new Error('image too small');
  const head = extractBits(rgba, HDR, 0);
  if (head[0] !== 0x50 || head[1] !== 0x4e || head[2] !== 0x47 || head[3] !== 0x38) throw new Error('this PNG does not contain a Penguin Console cartridge');
  const dv = new DataView(head.buffer);
  const len = dv.getUint32(4, true);
  if (len > (rgba.length / 4) * 0.75) throw new Error('cartridge image is damaged (bad length)');
  const all = extractBits(rgba, HDR + len, 0);
  const payload = all.subarray(HDR);
  if (crc32(payload) !== dv.getUint32(8, true)) throw new Error('cartridge image is damaged (checksum mismatch); was it re-saved or resized?');
  return payload;
}

export async function cartToPngBlob(cart) {
  const payload = serialize(cart);
  const { rgba, w, h } = renderCartArt(cart, payload.length + HDR);
  embed(rgba, payload);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.putImageData(new ImageData(rgba, w, h), 0, 0);
  return await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('PNG encoding failed'))), 'image/png'));
}

export async function pngBytesToCart(bytes) {
  const blob = new Blob([bytes], { type: 'image/png' });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('could not decode image')); img.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    return deserialize(extract(data));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function bytesToCart(bytes) {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return pngBytesToCart(bytes);
  return deserialize(bytes);
}

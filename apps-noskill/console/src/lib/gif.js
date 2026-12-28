// Minimal animated GIF encoder (16-colour global palette, LZW). Frames are Uint8Arrays of palette indices.
import { PALETTE_RGB } from './spec.js';

function lzw(minCode, data) {
  const clear = 1 << minCode, eoi = clear + 1;
  let size = minCode + 1, next = eoi + 1;
  const table = new Map();
  const out = [];
  let cur = 0, shift = 0;
  const emit = (code) => {
    cur |= code << shift; shift += size;
    while (shift >= 8) { out.push(cur & 255); cur >>>= 8; shift -= 8; }
  };
  emit(clear);
  let ib = data[0];
  for (let i = 1; i < data.length; i++) {
    const k = data[i];
    const key = (ib << 8) | k;
    const c = table.get(key);
    if (c === undefined) {
      emit(ib);
      if (next === 4096) { emit(clear); table.clear(); next = eoi + 1; size = minCode + 1; }
      else { if (next >= 1 << size) size++; table.set(key, next++); }
      ib = k;
    } else ib = c;
  }
  emit(ib);
  emit(eoi);
  if (shift > 0) out.push(cur & 255);
  return out;
}

export function encodeGif(frames, w = 128, h = 128, delayCs = 3, scale = 2) {
  const W = w * scale, H = h * scale;
  const b = [];
  const u16 = (v) => b.push(v & 255, (v >> 8) & 255);
  for (const ch of 'GIF89a') b.push(ch.charCodeAt(0));
  u16(W); u16(H);
  b.push(0xf3, 0, 0); // global colour table, 16 colours
  for (const [r, g, bl] of PALETTE_RGB) b.push(r, g, bl);
  // loop forever
  b.push(0x21, 0xff, 0x0b); for (const ch of 'NETSCAPE2.0') b.push(ch.charCodeAt(0)); b.push(3, 1, 0, 0, 0);
  for (const f of frames) {
    b.push(0x21, 0xf9, 4, 0, delayCs & 255, (delayCs >> 8) & 255, 0, 0);
    b.push(0x2c); u16(0); u16(0); u16(W); u16(H); b.push(0);
    let px;
    if (scale === 1) px = f;
    else {
      px = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) { const sy = Math.floor(y / scale) * w; for (let x = 0; x < W; x++) px[y * W + x] = f[sy + Math.floor(x / scale)]; }
    }
    b.push(4);
    const codes = lzw(4, px);
    for (let i = 0; i < codes.length; i += 255) { const n = Math.min(255, codes.length - i); b.push(n); for (let j = 0; j < n; j++) b.push(codes[i + j]); }
    b.push(0);
  }
  b.push(0x3b);
  return Uint8Array.from(b);
}

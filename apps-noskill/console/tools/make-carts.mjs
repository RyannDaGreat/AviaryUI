// Generates the demo cartridges as real PNG cart files into public/carts/ (run after editing demos: node tools/make-carts.mjs)
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { serialize, renderCartArt, embed } from '../src/lib/cart.js';
import { renderThumb } from '../src/lib/thumb.js';
import { DEMOS } from '../src/demos/index.js';

function crc(buf) { let c, crc = ~0; for (const b of buf) { c = (crc ^ b) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; }
function chunk(type, data) { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; }
function png(rgba, w, h) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

mkdirSync('public/carts', { recursive: true });
for (const d of DEMOS) {
  const cart = d.build();
  cart.label = renderThumb(cart, 170);
  const payload = serialize(cart);
  const { rgba, w, h } = renderCartArt(cart, payload.length + 12);
  embed(rgba, payload);
  const out = `public/carts/${d.id}.pgn.png`;
  writeFileSync(out, png(rgba, w, h));
  console.log(out, `${w}x${h}`, payload.length, 'bytes of cart data');
}
